import { el } from '../../lib/format';
import { setIcon } from '../../lib/icons';

type Point = { x: number; y: number };

// The three outer vertices of flight-plane.svg, relative to the image centre.
const outline = [[31, 0], [-29, -24], [-29, 24]] as const;
const planeScale = 66 / 72;

export function mountFlight(panel: HTMLElement) {
  const title = el('h2', 'wm-title', 'Полёт');
  const hint = el('p', 'wm-hint', 'Безделушка, если скучно. Кликни для вертушки или потяни назад для броска.');
  hint.id = 'wm-flight-hint';
  const stage = el('div', 'wm-flight-stage');
  const trail = el('canvas', 'wm-flight-trail');
  trail.setAttribute('aria-hidden', 'true');
  const plane = el('button', 'wm-flight-plane');
  plane.type = 'button';
  plane.setAttribute('aria-label', 'Покрутить самолётик');
  plane.setAttribute('aria-describedby', hint.id);
  const image = el('img');
  image.src = browser.runtime.getURL('/icons/flight-plane.svg' as Parameters<typeof browser.runtime.getURL>[0]);
  image.alt = '';
  image.draggable = false;
  plane.append(image);
  stage.append(trail, plane);
  const reset = el('button', 'wm-btn wm-secondary wm-flight-reset', 'Вернуть самолётик');
  reset.type = 'button';
  const icon = el('span');
  setIcon(icon, 'refresh');
  reset.prepend(icon);
  const controls = el('div', 'wm-flight-controls');
  const skins = el('div', 'wm-flight-skins');
  skins.setAttribute('role', 'group');
  skins.setAttribute('aria-label', 'Цвет самолётика');
  const filters = [
    ['Лазурный', 'none'],
    ['Сиреневый', 'hue-rotate(65deg) saturate(1.45)'],
    ['Персиковый', 'hue-rotate(166deg) saturate(1.6)'],
    ['Мятный', 'hue-rotate(315deg) saturate(1.6)'],
  ];
  for (const [name, filter] of filters) {
    const choice = el('button', 'wm-flight-skin');
    choice.type = 'button';
    choice.title = name!;
    choice.setAttribute('aria-label', name!);
    choice.setAttribute('aria-pressed', String(filter === 'none'));
    const sample = image.cloneNode() as HTMLImageElement;
    sample.style.setProperty('--plane-color', filter!);
    choice.append(sample);
    choice.addEventListener('click', () => {
      for (const option of skins.children) option.setAttribute('aria-pressed', String(option === choice));
      image.style.setProperty('--plane-color', filter!);
    });
    skins.append(choice);
  }
  controls.append(reset, skins);
  panel.append(title, hint, stage, controls);

  const context = trail.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let position: Point = { x: 0, y: 0 };
  let velocity: Point = { x: 0, y: 0 };
  let drag: { id: number; start: Point; origin: Point; heading: number; pull: Point } | undefined;
  let points: (Point & { at: number })[] = [];
  let frame = 0;
  let lastTime = 0;
  let angle = -16;
  let accent = '';
  let spin: Animation | undefined;

  function pose(heading: number) {
    const { x, y } = position;
    return `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${heading}deg)`;
  }

  function draw() {
    plane.style.transform = pose(angle);
  }

  function twirl() {
    if (reducedMotion.matches || spin?.playState === 'running') return;
    cancelAnimationFrame(frame);
    frame = 0;
    points = [];
    context?.clearRect(0, 0, width, height);
    spin = plane.animate([{ transform: pose(angle) }, { transform: pose(angle + 360) }], {
      duration: 420, easing: 'cubic-bezier(.3,.65,.25,1)',
    });
  }

  function home() {
    spin?.cancel();
    cancelAnimationFrame(frame);
    frame = 0;
    if (drag && plane.hasPointerCapture(drag.id)) plane.releasePointerCapture(drag.id);
    drag = undefined;
    delete stage.dataset.dragging;
    velocity = { x: 0, y: 0 };
    points = [];
    position = { x: width * .32, y: height * .59 };
    angle = -16;
    context?.clearRect(0, 0, width, height);
    draw();
  }

  reset.addEventListener('click', home);
  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = stage;
    if (clientWidth === width && clientHeight === height) return;
    const wasVisible = width > 0;
    const previous = { x: width, y: height };
    width = clientWidth;
    height = clientHeight;
    if (!width || !height) {
      home();
      return;
    }
    const ratio = Math.min(devicePixelRatio, 2);
    trail.width = width * ratio;
    trail.height = height * ratio;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (wasVisible && !drag) {
      spin?.cancel();
      position = fit(position.x * width / previous.x, position.y * height / previous.y);
      points = [];
      draw();
    } else {
      home();
    }
  }).observe(stage);

  function fit(x: number, y: number): Point {
    const radians = angle * Math.PI / 180;
    const cos = Math.cos(radians) * planeScale;
    const sin = Math.sin(radians) * planeScale;
    const stroke = .75 * planeScale;
    let minX = 0, maxX = 0, minY = 0, maxY = 0;
    for (const [px, py] of outline) {
      const offsetX = px * cos - py * sin;
      const offsetY = px * sin + py * cos;
      minX = Math.min(minX, offsetX);
      maxX = Math.max(maxX, offsetX);
      minY = Math.min(minY, offsetY);
      maxY = Math.max(maxY, offsetY);
    }
    return {
      x: Math.max(stroke - minX, Math.min(width - stroke - maxX, x)),
      y: Math.max(stroke - minY, Math.min(height - stroke - maxY, y)),
    };
  }

  function paintTrail(now: number) {
    if (!context) return;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = accent;
    context.lineCap = 'round';
    for (let i = 1; i < points.length; i++) {
      const point = points[i]!;
      const previous = points[i - 1]!;
      const life = Math.max(0, 1 - (now - point.at) / 480);
      context.globalAlpha = .58 * life ** 2;
      context.lineWidth = 1 + 3 * life;
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function fly(now: number) {
    const dt = Math.max(0, Math.min(now - lastTime, 32)) / 1000;
    lastTime = now;
    if (Math.hypot(velocity.x, velocity.y) > 20) {
      const next = { x: position.x + velocity.x * dt, y: position.y + velocity.y * dt };
      const decay = Math.exp(-1.75 * dt);
      const target = Math.atan2(velocity.y, velocity.x) * 180 / Math.PI;
      const turn = ((target - angle + 540) % 360 + 360) % 360 - 180;
      angle = ((angle + turn * (1 - Math.exp(-15 * dt))) % 360 + 360) % 360;
      position = fit(next.x, next.y);
      velocity.x *= decay * ((next.x - position.x) * velocity.x > 0 ? -.55 : 1);
      velocity.y *= decay * ((next.y - position.y) * velocity.y > 0 ? -.55 : 1);
      points.push({ ...position, at: now });
      draw();
    }
    while (points[0] && now - points[0].at >= 480) points.shift();
    paintTrail(now);
    frame = points.length ? requestAnimationFrame(fly) : 0;
  }

  function launch(x: number, y: number) {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) {
      angle = Math.atan2(y, x) * 180 / Math.PI;
      position = fit(position.x + x * .4, position.y + y * .4);
      context?.clearRect(0, 0, width, height);
      draw();
      return;
    }
    const gain = Math.min(9, Math.max(1250, Math.hypot(width, height) * 2.15) / Math.hypot(x, y));
    velocity = { x: x * gain, y: y * gain };
    lastTime = performance.now();
    points = [{ ...position, at: lastTime }];
    frame = requestAnimationFrame(fly);
  }

  plane.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(frame);
    frame = 0;
    context?.clearRect(0, 0, width, height);
    accent = getComputedStyle(stage).getPropertyValue('--signal').trim() || '#287fa8';
    drag = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: { ...position }, heading: angle, pull: { x: 0, y: 0 } };
    plane.setPointerCapture(event.pointerId);
  });
  plane.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const x = (drag.start.x - event.clientX) * .75;
    const y = (drag.start.y - event.clientY) * .75;
    drag.pull = { x, y };
    const distance = Math.hypot(x, y);
    if (distance < 6 && !stage.hasAttribute('data-dragging')) return;
    spin?.cancel();
    stage.dataset.dragging = '';
    angle = distance >= 6 ? Math.atan2(y, x) * 180 / Math.PI : drag.heading;
    position = fit(drag.origin.x - x, drag.origin.y - y);
    context?.clearRect(0, 0, width, height);
    if (distance > 3) {
      if (context && distance > 15) {
        context.save();
        context.fillStyle = accent;
        const reach = Math.min(150, 2 * distance);
        for (let step = 38; step < 38 + reach; step += 12) {
          context.globalAlpha = .55 * (1 - (step - 38) / reach);
          context.beginPath();
          context.arc(position.x + x / distance * step, position.y + y / distance * step, 2, 0, 2 * Math.PI);
          context.fill();
        }
        context.restore();
      }
    }
    draw();
  });
  plane.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const { origin, heading, pull: { x, y } } = drag;
    drag = undefined;
    delete stage.dataset.dragging;
    if (Math.hypot(x, y) >= 6) {
      launch(x, y);
    } else {
      position = origin;
      angle = heading;
      draw();
      twirl();
    }
  });
  plane.addEventListener('lostpointercapture', () => {
    if (drag) context?.clearRect(0, 0, width, height);
    drag = undefined;
    delete stage.dataset.dragging;
  });
  plane.addEventListener('click', event => {
    if (event.detail === 0) twirl();
  });
}
