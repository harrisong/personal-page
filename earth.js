// A geographic day/night clock, with city times independent of the viewer's zone.
const earthClock = {
    isInitialized: false,
    active: false,
    frame: null,
    renderer: null,
    failed: false,
    dragging: false,
    cities: {
        seattle: { lat: 47.6062, lon: -122.3321, name: 'Seattle', zone: 'America/Los_Angeles', color: 0xefb56e },
        hongkong: { lat: 22.3193, lon: 114.1694, name: 'Hong Kong', zone: 'Asia/Hong_Kong', color: 0x9fd2c0 }
    },

    init() {
        if (this.isInitialized) return;
        this.isInitialized = true;
        this.canvas = document.getElementById('earthCanvas');
        this.spinButton = document.getElementById('earthSpin');
        this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
        this.autoRotate = !this.motionPreference.matches;
        this.motionPreference.addEventListener('change', event => {
            if (event.matches) this.setRotation(false);
        });
        this.spinButton.addEventListener('click', () => this.setRotation(!this.autoRotate));
        document.querySelectorAll('[data-earth-city]').forEach(button => {
            button.addEventListener('click', () => this.locate(button.dataset.earthCity));
        });
        Object.values(this.cities).forEach(city => {
            city.timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: city.zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
            city.dateFormat = new Intl.DateTimeFormat('en-US', { timeZone: city.zone, weekday: 'short', month: 'short', day: 'numeric' });
            city.zoneFormat = new Intl.DateTimeFormat('en-US', { timeZone: city.zone, timeZoneName: 'short', hour: 'numeric' });
        });
        this.updateTime();
        this.updateSpinButton();
        this.setupControls();
        setInterval(() => {
            if (this.active && !document.hidden) this.updateTime();
        }, 1000);
        document.addEventListener('visibilitychange', () => {
            this.stopAnimation();
            if (!document.hidden && this.active) {
                this.updateTime();
                this.startAnimation();
            }
        });
    },

    setActive(active) {
        this.init();
        this.active = active;
        this.stopAnimation();
        if (!active) return;
        if (!this.renderer && !this.failed) this.setupScene();
        this.updateTime();
        this.resize();
        this.startAnimation();
    },

    setupScene() {
        try {
            this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
            this.renderer.setClearColor(0x000000, 0);
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
            this.camera.position.z = 3.65;
            this.globe = new THREE.Group();
            this.globe.rotation.set(20 * Math.PI / 180, 145 * Math.PI / 180, 0);
            this.scene.add(this.globe);
            this.sunDirection = new THREE.Vector3();

            const placeholder = new THREE.DataTexture(new Uint8Array([18, 52, 66, 255]), 1, 1);
            placeholder.needsUpdate = true;
            const material = new THREE.ShaderMaterial({
                uniforms: { worldMap: { value: placeholder }, sunDirection: { value: this.sunDirection } },
                vertexShader: `
                    varying vec2 vUv;
                    varying vec3 vNormal;
                    varying vec3 vViewNormal;
                    varying vec3 vViewPosition;
                    void main() {
                        vUv = uv;
                        vNormal = normal;
                        vViewNormal = normalize(normalMatrix * normal);
                        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
                        vViewPosition = viewPosition.xyz;
                        gl_Position = projectionMatrix * viewPosition;
                    }
                `,
                fragmentShader: `
                    uniform sampler2D worldMap;
                    uniform vec3 sunDirection;
                    varying vec2 vUv;
                    varying vec3 vNormal;
                    varying vec3 vViewNormal;
                    varying vec3 vViewPosition;
                    void main() {
                        vec3 mapColor = texture2D(worldMap, vUv).rgb;
                        float daylight = smoothstep(-0.09, 0.12, dot(normalize(vNormal), sunDirection));
                        vec3 color = mix(mapColor * 0.35, mapColor, daylight);
                        float rim = pow(1.0 - max(0.0, dot(normalize(vViewNormal), normalize(-vViewPosition))), 3.0);
                        color += vec3(0.12, 0.29, 0.34) * rim * 0.65;
                        gl_FragColor = vec4(color, 1.0);
                    }
                `
            });
            this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
            this.globe.add(this.earth);
            const atmosphere = new THREE.Mesh(
                new THREE.SphereGeometry(1.025, 64, 48),
                new THREE.MeshBasicMaterial({ color: 0x70adbd, side: THREE.BackSide, transparent: true, opacity: 0.15, depthWrite: false })
            );
            this.globe.add(atmosphere);

            new THREE.TextureLoader().load('assets/earth-map.webp', texture => {
                if (!this.renderer) { texture.dispose(); return; }
                texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
                material.uniforms.worldMap.value = texture;
                placeholder.dispose();
                this.render();
            }, undefined, () => {
                document.getElementById('earthMapCredit').textContent = 'Map preview unavailable';
            });

            Object.entries(this.cities).forEach(([id, city]) => {
                const position = this.latLonToVector3(city.lat, city.lon, 1.012);
                city.marker = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), new THREE.MeshBasicMaterial({ color: city.color }));
                city.marker.position.copy(position);
                this.globe.add(city.marker);
                const ring = new THREE.Mesh(new THREE.RingGeometry(0.021, 0.025, 32), new THREE.MeshBasicMaterial({ color: city.color, side: THREE.DoubleSide }));
                ring.position.copy(position);
                ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize());
                this.globe.add(ring);
                city.label = document.getElementById(`${id}Label`);
                city.worldPosition = new THREE.Vector3();
            });

            if ('ResizeObserver' in window) {
                this.resizeObserver = new ResizeObserver(() => this.resize());
                this.resizeObserver.observe(this.canvas);
            }
            window.addEventListener('resize', () => this.resize());
            window.addEventListener('canvasdensitychange', () => this.resize());
        } catch {
            this.failed = true;
            this.renderer?.dispose();
            this.renderer = null;
            document.getElementById('earthFallback').hidden = false;
            this.spinButton.disabled = true;
            document.querySelectorAll('[data-earth-city]').forEach(button => { button.disabled = true; });
        }
    },

    resize() {
        if (!this.renderer || !this.active) return;
        const width = this.canvas.getBoundingClientRect().width;
        if (!width) return;
        this.viewSize = width;
        this.renderer.setPixelRatio(window.devicePixelRatio || 1);
        this.renderer.setSize(width, width, false);
        this.render();
    },

    setupControls() {
        this.canvas.addEventListener('pointerdown', event => {
            if (!this.renderer || !event.isPrimary || event.button !== 0) return;
            this.dragging = true;
            this.pointer = { x: event.clientX, y: event.clientY };
            this.canvas.setPointerCapture(event.pointerId);
        });
        this.canvas.addEventListener('pointermove', event => {
            if (!this.dragging) return;
            this.globe.rotation.y += (event.clientX - this.pointer.x) * 0.007;
            this.globe.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.globe.rotation.x + (event.clientY - this.pointer.y) * 0.007));
            this.pointer = { x: event.clientX, y: event.clientY };
            this.render();
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
            this.canvas.addEventListener(type, () => { this.dragging = false; });
        });
        this.canvas.addEventListener('keydown', event => {
            if (!this.renderer || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            this.setRotation(false);
            if (event.key === 'ArrowLeft') this.globe.rotation.y -= 0.12;
            if (event.key === 'ArrowRight') this.globe.rotation.y += 0.12;
            if (event.key === 'ArrowUp') this.globe.rotation.x = Math.max(-Math.PI / 2, this.globe.rotation.x - 0.12);
            if (event.key === 'ArrowDown') this.globe.rotation.x = Math.min(Math.PI / 2, this.globe.rotation.x + 0.12);
            this.render();
        });
    },

    locate(id) {
        const city = this.cities[id];
        if (!city || !this.globe) return;
        this.setRotation(false);
        this.globe.rotation.set(city.lat * Math.PI / 180, (-90 - city.lon) * Math.PI / 180, 0);
        this.render();
    },

    updateSpinButton() {
        this.spinButton.textContent = this.autoRotate ? 'Auto-rotate on' : 'Auto-rotate off';
        this.spinButton.setAttribute('aria-pressed', String(this.autoRotate));
    },

    setRotation(enabled) {
        this.autoRotate = enabled;
        this.updateSpinButton();
        this.stopAnimation();
        this.startAnimation();
    },

    // NOAA's fractional-year approximation places sunlight geographically in UTC.
    getSunPosition(now) {
        const day = (now - Date.UTC(now.getUTCFullYear(), 0, 1)) / 86400000;
        const gamma = 2 * Math.PI / 365 * (day - 0.5);
        const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
            - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
            - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
        const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
            - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
        const minutes = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
        return { lat: declination * 180 / Math.PI, lon: (720 - minutes - equation) / 4 };
    },

    updateTime(now = new Date()) {
        const sun = this.getSunPosition(now);
        if (this.sunDirection) this.sunDirection.copy(this.latLonToVector3(sun.lat, sun.lon, 1));
        document.getElementById('earthUTC').textContent = `${now.toISOString().slice(11, 19)} UTC`;
        Object.entries(this.cities).forEach(([id, city]) => {
            const time = document.getElementById(`${id}Time`);
            time.textContent = city.timeFormat.format(now);
            time.dateTime = now.toISOString();
            document.getElementById(`${id}Date`).textContent = city.dateFormat.format(now);
            document.getElementById(`${id}Zone`).textContent = city.zoneFormat.formatToParts(now).find(part => part.type === 'timeZoneName').value;
            const lat = city.lat * Math.PI / 180;
            const declination = sun.lat * Math.PI / 180;
            const daylight = Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos((city.lon - sun.lon) * Math.PI / 180) > 0;
            const state = document.getElementById(`${id}Daylight`);
            state.textContent = daylight ? 'Daylight' : 'After dark';
            state.dataset.daylight = String(daylight);
        });
        this.render();
    },

    latLonToVector3(lat, lon, radius) {
        const latitude = lat * Math.PI / 180;
        const longitude = lon * Math.PI / 180;
        return new THREE.Vector3(radius * Math.cos(latitude) * Math.cos(longitude), radius * Math.sin(latitude), -radius * Math.cos(latitude) * Math.sin(longitude));
    },

    render() {
        if (!this.renderer || !this.active || document.hidden) return;
        this.renderer.render(this.scene, this.camera);
        Object.values(this.cities).forEach(city => {
            city.marker.getWorldPosition(city.worldPosition);
            const facing = city.worldPosition.dot(this.camera.position.clone().sub(city.worldPosition)) > 0;
            city.label.hidden = !facing;
            if (facing) {
                const projected = city.worldPosition.clone().project(this.camera);
                city.label.style.left = `${(projected.x + 1) / 2 * this.viewSize}px`;
                city.label.style.top = `${(1 - projected.y) / 2 * this.viewSize - 13}px`;
            }
        });
    },

    startAnimation() {
        if (!this.renderer || !this.active || document.hidden) return;
        this.render();
        if (!this.autoRotate || this.frame !== null) return;
        this.lastFrame = null;
        const tick = time => {
            this.frame = null;
            if (!this.active || document.hidden || !this.autoRotate) return;
            const delta = this.lastFrame === null ? 0 : Math.min((time - this.lastFrame) / 1000, 0.05);
            this.lastFrame = time;
            if (!this.dragging) this.globe.rotation.y += delta * 0.045;
            this.render();
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    },

    stopAnimation() {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }
};

document.addEventListener('DOMContentLoaded', () => earthClock.init());
