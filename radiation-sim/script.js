/* Radiation penetration simulator logic */
const UI = {
  typeButtons: Array.from(document.querySelectorAll('#radiationType button')),
  material: document.getElementById('material'),
  thickness: document.getElementById('thickness'),
  thicknessLabel: document.getElementById('thicknessLabel'),
  sourceStrength: document.getElementById('sourceStrength'),
  sourceStrengthLabel: document.getElementById('sourceStrengthLabel'),
  distance: document.getElementById('distance'),
  distanceLabel: document.getElementById('distanceLabel'),
  shieldToggle: document.getElementById('shieldToggle'),
  shield: document.getElementById('shield'),
  shieldMaterialLabel: document.getElementById('shieldMaterialLabel'),
  shieldThicknessLabel: document.getElementById('shieldThicknessLabel'),
  beamLayer: document.getElementById('beamLayer'),
  digitalCounter: document.getElementById('digitalCounter'),
  countRate: document.getElementById('countRate'),
  doseRate: document.getElementById('doseRate'),
  detector: document.getElementById('detector'),
};

const MATERIALS = {
  air: { density: 0.0012, attenuation: { alpha: 5.0, beta: 0.08, gamma: 0.002 } },
  paper: { density: 0.8, attenuation: { alpha: 20.0, beta: 0.4, gamma: 0.01 } },
  plastic: { density: 1.2, attenuation: { alpha: 25.0, beta: 0.7, gamma: 0.02 } },
  aluminum: { density: 2.7, attenuation: { alpha: 40.0, beta: 1.4, gamma: 0.06 } },
  lead: { density: 11.3, attenuation: { alpha: 60.0, beta: 3.0, gamma: 0.6 } },
  concrete: { density: 2.4, attenuation: { alpha: 35.0, beta: 1.2, gamma: 0.1 } },
};

const TYPE_BASE = {
  alpha: { ionising: 4.0, rangeBase: 40, spread: 70 },
  beta: { ionising: 2.0, rangeBase: 200, spread: 120 },
  gamma: { ionising: 0.8, rangeBase: 900, spread: 30 },
};

let state = {
  type: 'alpha',
  material: 'paper',
  thickness: 1,
  sourceStrength: 5,
  distance: 10, // cm
  shieldEnabled: true,
};

// WebAudio Geiger counter
let audioCtx; let geigerGain; let geigerClickBuf;
function setupAudio() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  geigerGain = audioCtx.createGain();
  geigerGain.gain.value = 0.3;
  geigerGain.connect(audioCtx.destination);
  geigerClickBuf = makeClickBuffer(audioCtx);
}
function makeClickBuffer(ctx) {
  const dur = 0.02;
  const sampleRate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(dur * sampleRate), sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    // short burst of noise with exponential decay
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length / 6));
  }
  return buffer;
}
function playClick() {
  if (!audioCtx) return;
  const src = audioCtx.createBufferSource();
  src.buffer = geigerClickBuf;
  src.connect(geigerGain);
  src.start();
}

// Physics-ish model (simplified)
function computeTransmission(type, material, thicknessMm) {
  const mat = MATERIALS[material];
  const base = TYPE_BASE[type];
  // alpha stopped strongly by almost all materials; beta moderate; gamma exponential
  const k = mat.attenuation[type];
  const thicknessCm = thicknessMm / 10; // convert to cm
  // Exponential attenuation: I = I0 * e^{-k * thickness}
  const transmitted = Math.exp(-k * thicknessCm);
  return transmitted;
}

function computeCountRate() {
  const S = state.sourceStrength; // 1..10
  const R = TYPE_BASE[state.type];
  const distFactor = 1 / (1 + (state.distance / 10)); // crude inverse-like
  const shieldT = state.shieldEnabled ? computeTransmission(state.type, state.material, state.thickness) : 1.0;
  const baseCounts = S * R.ionising * 20; // scale up for a nice needle movement
  const counts = baseCounts * distFactor * shieldT;
  return Math.max(0, counts);
}

function updateUIFromState() {
  // labels
  UI.thicknessLabel.textContent = state.thickness.toString();
  UI.sourceStrengthLabel.textContent = state.sourceStrength.toString();
  UI.distanceLabel.textContent = `${state.distance} cm`;
  UI.shieldMaterialLabel.textContent = capitalize(state.material);
  UI.shieldThicknessLabel.textContent = `${state.thickness} mm`;
  UI.shield.classList.toggle('hidden', !state.shieldEnabled);

  // shield visuals
  updateShieldVisual();

  // segmented buttons
  UI.typeButtons.forEach(b => b.classList.toggle('active', b.dataset.type === state.type));

  // detector needle and readout
  const counts = computeCountRate();
  const dose = counts * (state.type === 'gamma' ? 1.2 : state.type === 'beta' ? 0.8 : 0.5);
  UI.countRate.textContent = counts.toFixed(0);
  UI.doseRate.textContent = dose.toFixed(1);
  // update digital counter (rolling style)
  UI.digitalCounter.textContent = String(Math.round(counts)).padStart(3, '0');

  // beams
  // emission is scheduled separately for smoother randomness
}

function materialColorRGB(material) {
  // Simple color mapping per material (RGB as string for CSS var)
  switch (material) {
    case 'paper': return '255, 255, 255'; // light
    case 'plastic': return '120, 200, 255'; // soft blue
    case 'aluminum': return '190, 190, 200'; // silvery
    case 'lead': return '90, 90, 110'; // dark grey
    case 'concrete': return '150, 160, 170'; // concrete grey
    case 'air': return '33, 212, 253'; // accent tint
    default: return '255, 255, 255';
  }
}

function updateShieldVisual() {
  const rgb = materialColorRGB(state.material);
  // Map thickness (0..100 mm) to visual params
  const t = Math.max(0, Math.min(100, state.thickness));
  const opacity = Math.min(0.75, 0.06 + t * 0.006); // stronger visual with thickness
  UI.shield.style.setProperty('--shield-rgb', rgb);
  UI.shield.style.setProperty('--shield-opacity', opacity.toString());
  UI.shield.style.setProperty('--shield-thickness', t.toString());
}

function renderBeams(counts) {
  UI.beamLayer.innerHTML = '';
  const n = Math.min(60, Math.round(counts / 8) + 5);
  for (let i = 0; i < n; i++) {
    const dy = (Math.random() - 0.5) * TYPE_BASE[state.type].spread;
    const opacityEnd = Math.min(1, computeTransmission(state.type, state.material, state.thickness) + 0.05);
    const topPx = 120 + (Math.random() * 60 - 30);
    const duration = 1.2 + Math.random() * 0.8;

    if (state.type === 'alpha') {
      const cluster = document.createElement('div');
      cluster.className = 'alpha-cluster';
      cluster.style.setProperty('--dy', `${dy}px`);
      cluster.style.setProperty('--endOpacity', opacityEnd.toString());
      cluster.style.top = `${topPx}px`;
      cluster.style.animation = `wave-fly ${duration}s linear forwards`;
      // layout four dots in a tight square (2p + 2n)
      const positions = [
        { x: 0, y: 0, type: 'proton' },
        { x: 12, y: 0, type: 'proton' },
        { x: 0, y: 12, type: 'neutron' },
        { x: 12, y: 12, type: 'neutron' },
      ];
      positions.forEach(pos => {
        const d = document.createElement('div');
        d.className = `alpha-dot ${pos.type}`;
        d.style.left = `${pos.x}px`;
        d.style.top = `${pos.y}px`;
        cluster.appendChild(d);
      });
      UI.beamLayer.appendChild(cluster);
    } else if (state.type === 'gamma') {
      const wave = document.createElement('div');
      wave.className = 'gamma-wave';
      wave.style.setProperty('--dy', `${dy}px`);
      wave.style.setProperty('--endOpacity', opacityEnd.toString());
      wave.style.top = `${topPx}px`;
      wave.style.animation = `wave-fly ${duration}s linear forwards`;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      const defs = document.createElementNS(svgNS, 'defs');
      const grad = document.createElementNS(svgNS, 'linearGradient');
      grad.id = `gammaGrad-${Math.random().toString(36).slice(2)}`;
      grad.setAttribute('x1', '0%'); grad.setAttribute('y1', '0%');
      grad.setAttribute('x2', '100%'); grad.setAttribute('y2', '0%');
      const s1 = document.createElementNS(svgNS, 'stop'); s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#21d4fd');
      const s2 = document.createElementNS(svgNS, 'stop'); s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#b721ff');
      grad.appendChild(s1); grad.appendChild(s2);
      defs.appendChild(grad);
      svg.appendChild(defs);

      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('class', 'gamma-path');
      path.setAttribute('stroke', `url(#${grad.id})`);
      // build a sine-like path
      const W = 220; const H = 40; const A = 12; const freq = 2;
      let dStr = `M 0 ${H/2}`;
      for (let x = 0; x <= W; x += 10) {
        const y = H/2 + Math.sin((x / W) * freq * Math.PI * 2) * A;
        dStr += ` L ${x} ${y}`;
      }
      path.setAttribute('d', dStr);
      svg.appendChild(path);
      wave.appendChild(svg);
      UI.beamLayer.appendChild(wave);
    } else {
      // beta: single particle dot
      const p = document.createElement('div');
      p.className = 'particle beta';
      p.style.setProperty('--dy', `${dy}px`);
      p.style.setProperty('--endOpacity', opacityEnd.toString());
      p.style.top = `${topPx}px`;
      p.style.animation = `fly ${duration}s linear forwards`;
      UI.beamLayer.appendChild(p);
    }
  }
}

// Geiger ticking based on counts
let geigerTimer;
function scheduleGeiger() {
  if (geigerTimer) cancelAnimationFrame(geigerTimer);
  const targetCps = computeCountRate();
  let nextTime = performance.now();
  function tick(now) {
    const lambda = Math.max(1, targetCps); // clicks per second
    // exponential inter-arrival for Poisson process
    const intervalMs = (-Math.log(1 - Math.random()) / lambda) * 1000;
    if (now >= nextTime) {
      playClick();
      nextTime = now + intervalMs;
    }
    geigerTimer = requestAnimationFrame(tick);
  }
  geigerTimer = requestAnimationFrame(tick);
}

// Continuous particle emission using Poisson timing
let emissionTimer;
function scheduleEmission() {
  if (emissionTimer) cancelAnimationFrame(emissionTimer);
  let nextEmit = performance.now();
  function emitLoop(now) {
    const cps = computeCountRate();
    const lambda = Math.max(0.5, cps / 4); // convert counts to visual emission rate
    const intervalMs = (-Math.log(1 - Math.random()) / lambda) * 1000;
    if (now >= nextEmit) {
      emitOneParticle();
      nextEmit = now + intervalMs;
    }
    emissionTimer = requestAnimationFrame(emitLoop);
  }
  emissionTimer = requestAnimationFrame(emitLoop);
}

function emitOneParticle() {
  const dy = (Math.random() - 0.5) * TYPE_BASE[state.type].spread;
  const opacityEnd = Math.min(1, computeTransmission(state.type, state.material, state.thickness) + 0.05);
  const topPx = 120 + (Math.random() * 60 - 30);
  const duration = 1.2 + Math.random() * 0.8;

  if (state.type === 'alpha') {
    const cluster = document.createElement('div');
    cluster.className = 'alpha-cluster';
    cluster.style.setProperty('--dy', `${dy}px`);
    cluster.style.setProperty('--endOpacity', opacityEnd.toString());
    cluster.style.top = `${topPx}px`;
    cluster.style.animation = `wave-fly ${duration}s linear forwards`;
    const positions = [
      { x: 0, y: 0, type: 'proton' },
      { x: 12, y: 0, type: 'proton' },
      { x: 0, y: 12, type: 'neutron' },
      { x: 12, y: 12, type: 'neutron' },
    ];
    positions.forEach(pos => {
      const d = document.createElement('div');
      d.className = `alpha-dot ${pos.type}`;
      d.style.left = `${pos.x}px`;
      d.style.top = `${pos.y}px`;
      cluster.appendChild(d);
    });
    UI.beamLayer.appendChild(cluster);
    removeAfterAnimation(cluster);
  } else if (state.type === 'gamma') {
    const wave = document.createElement('div');
    wave.className = 'gamma-wave';
    wave.style.setProperty('--dy', `${dy}px`);
    wave.style.setProperty('--endOpacity', opacityEnd.toString());
    wave.style.top = `${topPx}px`;
    wave.style.animation = `wave-fly ${duration}s linear forwards`;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    const defs = document.createElementNS(svgNS, 'defs');
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.id = `gammaGrad-${Math.random().toString(36).slice(2)}`;
    grad.setAttribute('x1', '0%'); grad.setAttribute('y1', '0%');
    grad.setAttribute('x2', '100%'); grad.setAttribute('y2', '0%');
    const s1 = document.createElementNS(svgNS, 'stop'); s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#21d4fd');
    const s2 = document.createElementNS(svgNS, 'stop'); s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#b721ff');
    grad.appendChild(s1); grad.appendChild(s2);
    defs.appendChild(grad);
    svg.appendChild(defs);
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('class', 'gamma-path');
    path.setAttribute('stroke', `url(#${grad.id})`);
    const W = 220; const H = 40; const A = 12; const freq = 2;
    let dStr = `M 0 ${H/2}`;
    for (let x = 0; x <= W; x += 10) {
      const y = H/2 + Math.sin((x / W) * freq * Math.PI * 2) * A;
      dStr += ` L ${x} ${y}`;
    }
    path.setAttribute('d', dStr);
    svg.appendChild(path);
    wave.appendChild(svg);
    UI.beamLayer.appendChild(wave);
    removeAfterAnimation(wave);
  } else {
    const p = document.createElement('div');
    p.className = 'particle beta';
    p.style.setProperty('--dy', `${dy}px`);
    p.style.setProperty('--endOpacity', opacityEnd.toString());
    p.style.top = `${topPx}px`;
    p.style.animation = `fly ${duration}s linear forwards`;
    UI.beamLayer.appendChild(p);
    removeAfterAnimation(p);
  }
}

function removeAfterAnimation(el) {
  el.addEventListener('animationend', () => {
    el.remove();
  }, { once: true });
}

function bindEvents() {
  UI.typeButtons.forEach(btn => btn.addEventListener('click', () => {
    state.type = btn.dataset.type;
    updateUIFromState();
    scheduleGeiger();
    scheduleEmission();
  }));

  UI.material.addEventListener('change', () => {
    state.material = UI.material.value;
    updateUIFromState();
  });

  UI.thickness.addEventListener('input', () => {
    state.thickness = parseInt(UI.thickness.value, 10);
    updateUIFromState();
  });

  UI.sourceStrength.addEventListener('input', () => {
    state.sourceStrength = parseInt(UI.sourceStrength.value, 10);
    UI.sourceStrengthLabel.textContent = String(state.sourceStrength);
    updateUIFromState();
    scheduleGeiger();
    scheduleEmission();
  });

  UI.distance.addEventListener('input', () => {
    state.distance = parseInt(UI.distance.value, 10);
    UI.distanceLabel.textContent = `${state.distance} cm`;
    updateUIFromState();
    scheduleGeiger();
    scheduleEmission();
  });

  UI.shieldToggle.addEventListener('change', () => {
    state.shieldEnabled = UI.shieldToggle.checked;
    updateUIFromState();
  });

  // Enable audio on first interaction (required by browsers)
  document.body.addEventListener('click', () => { if (!audioCtx) setupAudio(); }, { once: true });
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function init() {
  // default material reflect UI
  state.material = UI.material.value;
  updateUIFromState();
  bindEvents();
  scheduleGeiger();
  scheduleEmission();
}

window.addEventListener('DOMContentLoaded', init);
