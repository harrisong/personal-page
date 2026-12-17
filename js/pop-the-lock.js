// Measure each sweep from its starting angle so timing is independent of frame rate.
const popTheLock = (() => {
    const dial = document.getElementById('lockDial');
    const pin = document.getElementById('lockPin');
    const dot = document.getElementById('lockDot');
    const counter = document.getElementById('lockRemaining');
    const action = document.getElementById('lockAction');
    const status = document.getElementById('lockStatus');
    const hitWindow = 10; // Degrees on either side of the target.
    let level = 1;
    let remaining = level;
    let state = 'ready';
    let direction = 1;
    let startAngle = 0;
    let distance = 120;
    let startedAt = 0;
    let elapsed = 0;
    let frame;

    function travel(now) {
        const speed = Math.min(200, 95 + 5 * level);
        return Math.max(0, now - startedAt) * speed / 1000;
    }

    function draw(degrees) {
        pin.setAttribute('transform', `rotate(${startAngle + direction * degrees} 120 154)`);
    }

    function placeTarget() {
        distance = 65 + Math.random() * 220;
        dot.setAttribute('transform', `rotate(${startAngle + direction * distance} 120 154)`);
        dot.style.visibility = 'visible';
    }

    function miss() {
        state = 'ready';
        cancelAnimationFrame(frame);
        action.textContent = `Retry level ${level}`;
        status.textContent = 'Missed the dot. Try this lock again.';
    }

    function animate(now) {
        const degrees = travel(now);
        draw(degrees);
        if (degrees > distance + hitWindow) miss();
        else frame = requestAnimationFrame(animate);
    }

    function tap() {
        const now = performance.now();
        if (state !== 'playing') {
            if (state !== 'paused') {
                remaining = level;
                counter.textContent = remaining;
                startAngle = 0;
                direction = 1;
                elapsed = 0;
                placeTarget();
            }
            startedAt = now - elapsed;
            state = 'playing';
            action.textContent = 'Tap on the dot';
            status.textContent = `Level ${level} · ${remaining} to go.`;
            animate(now);
            return;
        }

        const degrees = travel(now);
        draw(degrees);
        if (Math.abs(distance - degrees) > hitWindow) {
            miss();
            return;
        }
        remaining--;
        counter.textContent = remaining;
        if (remaining === 0) {
            cancelAnimationFrame(frame);
            state = 'ready';
            status.textContent = `Level ${level} unlocked!`;
            level++;
            action.textContent = `Start level ${level}`;
            dot.style.visibility = 'hidden';
            return;
        }
        startAngle += direction * degrees;
        direction *= -1;
        startedAt = now;
        placeTarget();
        status.textContent = `Hit! ${remaining} to go.`;
    }

    function pause() {
        if (state !== 'playing') return;
        elapsed = performance.now() - startedAt;
        cancelAnimationFrame(frame);
        state = 'paused';
        action.textContent = 'Resume';
        status.textContent = `Level ${level} paused.`;
    }

    dial.addEventListener('click', tap);
    dial.addEventListener('keydown', event => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) tap();
    });
    dial.addEventListener('keyup', event => {
        if (event.key === ' ') event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    dot.setAttribute('transform', `rotate(${distance} 120 154)`);
    return { pause };
})();
