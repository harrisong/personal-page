// A sharp geographic clock with two directed energy lanes across the Pacific.
const earthClock = {
    isInitialized: false,
    active: false,
    frame: null,
    renderer: null,
    failed: false,
    dragging: false,
    flowTime: 0,
    cities: {
        seattle: { lat: 47.6062, lon: -122.3321, name: 'Seattle', zone: 'America/Los_Angeles', color: 0xffb86b },
        hongkong: { lat: 22.3193, lon: 114.1694, name: 'Hong Kong', zone: 'Asia/Hong_Kong', color: 0x77e5db }
    },

    init() {
        if (this.isInitialized) return;
        this.isInitialized = true;
        this.canvas = document.getElementById('earthCanvas');
        this.spinButton = document.getElementById('earthSpin');
        this.energyButton = document.getElementById('earthEnergy');
        this.dashboard = document.querySelector('.earth-dashboard');
        this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
        this.autoRotate = false;
        this.energyFlow = !this.motionPreference.matches;
        this.motionPreference.addEventListener('change', event => {
            if (event.matches) {
                this.setRotation(false);
                this.setEnergy(false);
            }
        });
        this.spinButton.addEventListener('click', () => this.setRotation(!this.autoRotate));
        this.energyButton.addEventListener('click', () => this.setEnergy(!this.energyFlow));
        document.getElementById('earthOverview').addEventListener('click', () => this.overview());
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
        this.updateEnergyButton();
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
            this.camera.position.z = 3.9;
            this.globe = new THREE.Group();
            this.scene.add(this.globe);
            this.sunDirection = new THREE.Vector3();

            const placeholder = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
            placeholder.needsUpdate = true;
            const derivatives = this.renderer.capabilities.isWebGL2 || this.renderer.extensions.has('OES_standard_derivatives');
            const material = new THREE.ShaderMaterial({
                uniforms: { worldMap: { value: placeholder }, sunDirection: { value: this.sunDirection } },
                extensions: { derivatives },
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
                        float mask = texture2D(worldMap, vUv).r;
                        float edge = ${derivatives ? 'max(fwidth(mask) * 0.65, 0.025)' : '0.06'};
                        float land = smoothstep(0.5 - edge, 0.5 + edge, mask);
                        float daylight = smoothstep(-0.09, 0.12, dot(normalize(vNormal), sunDirection));
                        vec3 ocean = mix(vec3(0.018, 0.055, 0.09), vec3(0.035, 0.14, 0.19), daylight);
                        vec3 continent = mix(vec3(0.07, 0.23, 0.26), vec3(0.28, 0.55, 0.49), daylight);
                        vec3 color = mix(ocean, continent, land);
                        vec2 grid = vUv * vec2(24.0, 12.0);
                        vec2 distanceToLine = abs(fract(grid - 0.5) - 0.5);
                        vec2 gridWidth = ${derivatives ? 'max(fwidth(grid) * 0.65, vec2(0.0001))' : 'vec2(0.008)'};
                        vec2 lines = 1.0 - smoothstep(vec2(0.0), gridWidth, distanceToLine);
                        color += vec3(0.13, 0.27, 0.30) * max(lines.x, lines.y) * mix(0.23, 0.08, land);
                        float rim = pow(1.0 - max(0.0, dot(normalize(vViewNormal), normalize(-vViewPosition))), 3.0);
                        color += vec3(0.06, 0.30, 0.37) * rim * 0.65;
                        gl_FragColor = vec4(color, 1.0);
                    }
                `
            });
            this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 96), material);
            this.globe.add(this.earth);
            const atmosphere = new THREE.Mesh(
                new THREE.SphereGeometry(1.018, 96, 64),
                new THREE.MeshBasicMaterial({ color: 0x54a8c1, side: THREE.BackSide, transparent: true, opacity: 0.14, depthWrite: false })
            );
            this.globe.add(atmosphere);

            new THREE.TextureLoader().load('assets/earth-land-mask.webp', texture => {
                if (!this.renderer) { texture.dispose(); return; }
                texture.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
                texture.minFilter = THREE.LinearMipmapLinearFilter;
                texture.magFilter = THREE.LinearFilter;
                material.uniforms.worldMap.value = texture;
                placeholder.dispose();
                this.textureReady = true;
                this.updateMapStatus();
                this.render();
            }, undefined, () => {
                this.textureFailed = true;
                this.updateMapStatus();
            });
            fetch('assets/earth-coastlines.json').then(response => {
                if (!response.ok) throw new Error('Coastline data unavailable');
                return response.json();
            }).then(data => {
                if (!this.renderer) return;
                this.createCoastlines(data);
                this.updateMapStatus();
                this.render();
            }).catch(() => {
                this.coastlinesFailed = true;
                this.updateMapStatus();
            });

            Object.entries(this.cities).forEach(([id, city]) => {
                const position = this.latLonToVector3(city.lat, city.lon, 1.018);
                city.marker = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 12), new THREE.MeshBasicMaterial({ color: city.color }));
                city.marker.position.copy(position);
                this.globe.add(city.marker);
                const ring = new THREE.Mesh(new THREE.RingGeometry(0.021, 0.025, 32), new THREE.MeshBasicMaterial({ color: city.color, side: THREE.DoubleSide }));
                ring.position.copy(position);
                ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize());
                this.globe.add(ring);
                city.pulse = new THREE.Mesh(new THREE.RingGeometry(0.029, 0.032, 40), new THREE.MeshBasicMaterial({ color: city.color, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false }));
                city.pulse.position.copy(position);
                city.pulse.quaternion.copy(ring.quaternion);
                this.globe.add(city.pulse);
                city.label = document.getElementById(`${id}Label`);
                city.worldPosition = new THREE.Vector3();
            });
            this.createRoutes();
            this.overview();

            if ('ResizeObserver' in window) {
                this.resizeObserver = new ResizeObserver(() => this.resize());
                this.resizeObserver.observe(this.canvas);
            }
            window.addEventListener('resize', () => this.resize());
            window.addEventListener('canvasdensitychange', () => this.resize());
            this.canvas.addEventListener('webglcontextlost', event => {
                event.preventDefault();
                this.failScene();
            });
        } catch {
            this.failScene();
        }
    },

    failScene() {
        this.stopAnimation();
        this.failed = true;
        this.autoRotate = false;
        this.energyFlow = false;
        this.updateSpinButton();
        this.updateEnergyButton();
        this.renderer?.dispose();
        this.renderer = null;
        this.dashboard.classList.remove('energy-active');
        document.getElementById('earthFallback').hidden = false;
        document.getElementById('earthMapStatus').textContent = 'City clocks live · 3D unavailable';
        this.spinButton.disabled = true;
        this.energyButton.disabled = true;
        document.getElementById('earthOverview').disabled = true;
        document.querySelectorAll('[data-earth-city]').forEach(button => { button.disabled = true; });
        Object.values(this.cities).forEach(city => { if (city.label) city.label.hidden = true; });
    },

    updateMapStatus() {
        if (this.failed) return;
        const status = this.textureReady ? (this.coastlines ? '4K land · Vector coastlines' : this.coastlinesFailed ? '4K land · Coastline overlay unavailable' : '4K land · Loading coastlines')
            : this.textureFailed ? (this.coastlines ? 'Vector coastlines · Land fill unavailable' : 'Land fill unavailable') : 'Loading high-resolution geography';
        document.getElementById('earthMapStatus').textContent = status;
    },

    createCoastlines(data) {
        const positions = [];
        data.lines.forEach(line => {
            for (let index = 2; index < line.length; index += 2) {
                const aLon = line[index - 2] / data.precision, aLat = line[index - 1] / data.precision;
                const bLon = line[index] / data.precision, bLat = line[index + 1] / data.precision;
                const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bLon - aLon), Math.abs(bLat - aLat)) / 2));
                let previous = this.latLonToVector3(aLat, aLon, 1.0022);
                for (let step = 1; step <= steps; step++) {
                    const point = this.latLonToVector3(aLat + (bLat - aLat) * step / steps, aLon + (bLon - aLon) * step / steps, 1.0022);
                    positions.push(previous.x, previous.y, previous.z, point.x, point.y, point.z);
                    previous = point;
                }
            }
        });
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const material = new THREE.ShaderMaterial({
            uniforms: { sunDirection: { value: this.sunDirection } },
            transparent: true, depthWrite: false,
            vertexShader: `
                varying vec3 vNormal;
                void main() {
                    vNormal = normalize(position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 sunDirection;
                varying vec3 vNormal;
                void main() {
                    float day = smoothstep(-0.09, 0.12, dot(normalize(vNormal), sunDirection));
                    gl_FragColor = vec4(mix(vec3(0.20, 0.43, 0.48), vec3(0.60, 0.82, 0.73), day), 0.72);
                }
            `
        });
        this.coastlines = new THREE.LineSegments(geometry, material);
        this.globe.add(this.coastlines);
    },

    createRoutes() {
        const a = this.latLonToVector3(this.cities.seattle.lat, this.cities.seattle.lon, 1);
        const b = this.latLonToVector3(this.cities.hongkong.lat, this.cities.hongkong.lon, 1);
        const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
        const normal = a.clone().cross(b).normalize();
        // Look slightly south of the great-circle plane so the raised lanes read as arcs.
        this.routeCenter = a.clone().add(b).normalize().addScaledVector(normal, 0.28).normalize();
        document.getElementById('earthDistance').textContent = `${Math.round(angle * 6371).toLocaleString('en-US')} km`;
        this.routes = [this.cities.seattle.color, this.cities.hongkong.color].map((color, lane) => {
            const points = Array.from({ length: 97 }, (_, index) => {
                const t = index / 96;
                const point = a.clone().multiplyScalar(Math.sin((1 - t) * angle) / Math.sin(angle)).addScaledVector(b, Math.sin(t * angle) / Math.sin(angle));
                point.addScaledVector(normal, Math.sin(Math.PI * t) * (lane ? -0.032 : 0.032)).normalize();
                return point.multiplyScalar(1.018 + Math.sin(Math.PI * t) * 0.24);
            });
            const curve = new THREE.CatmullRomCurve3(points);
            const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.008, 6, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false }));
            this.globe.add(glow);
            const material = new THREE.ShaderMaterial({
                uniforms: { routeColor: { value: new THREE.Color(color) }, flowTime: { value: this.flowTime }, direction: { value: lane ? -1 : 1 } },
                transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    uniform vec3 routeColor;
                    uniform float flowTime;
                    uniform float direction;
                    varying vec2 vUv;
                    void main() {
                        float phase = fract((vUv.x * direction - flowTime * 0.13) * 3.0);
                        float head = 1.0 - smoothstep(0.0, 0.075, min(phase, 1.0 - phase));
                        float trail = pow(phase, 7.0);
                        vec3 color = mix(routeColor, vec3(1.0), head * 0.8);
                        gl_FragColor = vec4(color, 0.25 + 0.75 * max(head, trail));
                    }
                `
            });
            const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 192, 0.0028, 8, false), material);
            this.globe.add(core);
            const heads = Array.from({ length: 3 }, () => {
                const head = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.65) }));
                this.globe.add(head);
                return head;
            });
            return { curve, material, heads, direction: lane ? -1 : 1 };
        });
        this.updateEnergy(0);
    },

    updateEnergy(delta) {
        if (!this.routes) return;
        this.flowTime += delta;
        this.routes.forEach(route => {
            route.material.uniforms.flowTime.value = this.flowTime;
            route.heads.forEach((head, index) => {
                const progress = (this.flowTime * 0.13 + index / 3) % 1;
                head.position.copy(route.curve.getPointAt(route.direction > 0 ? progress : 1 - progress));
            });
        });
        Object.values(this.cities).forEach((city, index) => {
            const phase = (this.flowTime * 0.6 + index * 0.5) % 1;
            city.pulse.scale.setScalar(1 + phase * 1.4);
            city.pulse.material.opacity = (1 - phase) * 0.65;
        });
    },

    overview() {
        if (!this.globe || !this.routeCenter) return;
        const lat = Math.asin(this.routeCenter.y);
        const lon = Math.atan2(-this.routeCenter.z, this.routeCenter.x);
        this.globe.rotation.set(lat, -Math.PI / 2 - lon, 0);
        this.setRotation(false);
        this.render();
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

    updateEnergyButton() {
        this.energyButton.textContent = this.energyFlow ? 'Energy flow on' : 'Energy flow off';
        this.energyButton.setAttribute('aria-pressed', String(this.energyFlow));
        this.dashboard.classList.toggle('energy-active', this.energyFlow && this.active && !document.hidden && !this.failed);
    },

    setEnergy(enabled) {
        this.energyFlow = enabled;
        this.updateEnergyButton();
        this.stopAnimation();
        this.startAnimation();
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
        const localMinutes = city => {
            const parts = city.timeFormat.formatToParts(now);
            return Number(parts.find(part => part.type === 'hour').value) * 60 + Number(parts.find(part => part.type === 'minute').value);
        };
        const difference = (localMinutes(this.cities.hongkong) - localMinutes(this.cities.seattle) + 1440) % 1440;
        document.getElementById('earthOffset').textContent = `Hong Kong +${difference / 60}h`;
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
        this.updateEnergyButton();
        if (!this.renderer || !this.active || document.hidden) return;
        this.render();
        if ((!this.autoRotate && !this.energyFlow) || this.frame !== null) return;
        this.lastFrame = null;
        const tick = time => {
            this.frame = null;
            if (!this.active || document.hidden || (!this.autoRotate && !this.energyFlow)) return;
            const delta = this.lastFrame === null ? 0 : Math.min((time - this.lastFrame) / 1000, 0.05);
            this.lastFrame = time;
            if (this.autoRotate && !this.dragging) this.globe.rotation.y += delta * 0.035;
            if (this.energyFlow) this.updateEnergy(delta);
            this.render();
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    },

    stopAnimation() {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
        this.dashboard?.classList.remove('energy-active');
    }
};

document.addEventListener('DOMContentLoaded', () => earthClock.init());
