import * as colorTools from './color-tools.js?v=3';
const channels = ({ lightness, chroma, hueDegrees, alpha }) => ({
  lightness: lightness * 100, chroma, hue: hueDegrees, alpha,
});
const presets = {
  cherry: { ...channels(colorTools.parseColorInput('#ff0000')), name: 'Signal Red' },
  lagoon: { alpha: 1, chroma: 0.165, hue: 218, lightness: 74, name: 'Lagoon Blue' },
  citrus: { alpha: 1, chroma: 0.22, hue: 122, lightness: 84, name: 'Citrus Pop' },
  orchid: { alpha: 1, chroma: 0.2, hue: 328, lightness: 68, name: 'Orchid Glow' },
  slate: { alpha: 0.88, chroma: 0.03, hue: 255, lightness: 52, name: 'Slate Glass' },
};

const format = (value, digits = 2) => Number(value.toFixed(digits)).toString();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const selectors = {
  alpha: document.querySelector('[data-alpha-value]'),
  chroma: document.querySelector('[data-chroma-value]'),
  hue: document.querySelector('[data-hue-value]'),
  hexHero: document.querySelector('[data-live-hex]'),
  code: document.querySelector('[data-live-code]'),
  codeColor: document.querySelector('[data-code-swatch]'),
  codeInk: document.querySelector('[data-code-ink]'),
  inkSwatch: document.querySelector('[data-ink-swatch]'),
  lightness: document.querySelector('[data-lightness-value]'),
  name: document.querySelector('[data-output-name]'),
  previewSurface: document.querySelector('[data-preview-surface]'),
  year: document.querySelector('[data-current-year]'),
};

const controls = Array.from(document.querySelectorAll('[data-channel]'));
const presetButtons = Array.from(document.querySelectorAll('[data-preset]'));
const oklchRamp = document.querySelector('[data-oklch-ramp]');
const hslRamp = document.querySelector('[data-hsl-ramp]');
const tokenCloud = document.querySelector('[data-token-cloud]');
const rampStops = [0.94, 0.82, 0.7, 0.58, 0.46, 0.34];
const rampNodes = { hsl: [], oklch: [] };

const state = { ...presets.cherry };
let renderFrame = 0;
const livingGlow = document.querySelector('[data-living-glow]');
const ambientToggle = document.querySelector('[data-ambient-toggle]');
let ambientTimer = 0;
function paintAmbient() {
  ambientTimer = 0;
  if (!ambientToggle.checked || document.hidden) return;
  const chroma = Math.min(0.17, state.chroma) * state.alpha;
  const lightness = 60 + state.lightness * 0.16;
  livingGlow.style.setProperty('--warm', `oklch(${lightness}% ${chroma} ${state.hue - 24})`);
  livingGlow.style.setProperty('--cool', `oklch(${lightness}% ${chroma} ${state.hue + 168})`);
}
function scheduleAmbient() {
  if (!ambientTimer && ambientToggle.checked && !document.hidden) ambientTimer = window.setTimeout(paintAmbient, 120);
}
ambientToggle.addEventListener('change', () => {
  livingGlow.hidden = !ambientToggle.checked;
  if (ambientToggle.checked) paintAmbient();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleAmbient(); });

const oklchToSrgb = (color) => colorTools.oklchToSrgb({ ...color, hueDegrees: color.hue });

const { rgbToHex } = colorTools;

const createRampNode = () => {
  const wrapper = document.createElement('div');
  wrapper.className = 'ladder-swatch';
  const swatch = document.createElement('span');
  const code = document.createElement('code');
  wrapper.append(swatch, code);
  return { code, swatch, wrapper };
};

const updateRampNode = (node, color, label) => {
  node.swatch.style.setProperty('--swatch', color);
  node.code.textContent = label;
};

const ensureRampNodes = () => {
  if (!oklchRamp || !hslRamp || rampNodes.oklch.length > 0 || rampNodes.hsl.length > 0) {
    return;
  }

  const oklchFragment = document.createDocumentFragment();
  const hslFragment = document.createDocumentFragment();

  rampStops.forEach(() => {
    const oklchNode = createRampNode();
    const hslNode = createRampNode();
    rampNodes.oklch.push(oklchNode);
    rampNodes.hsl.push(hslNode);
    oklchFragment.append(oklchNode.wrapper);
    hslFragment.append(hslNode.wrapper);
  });

  oklchRamp.append(oklchFragment);
  hslRamp.append(hslFragment);
};

const renderRamps = (hslBase) => {
  if (!oklchRamp || !hslRamp) {
    return;
  }

  ensureRampNodes();

  rampStops.forEach((lightness, index) => {
    updateRampNode(
      rampNodes.oklch[index],
      `oklch(${lightness} ${state.chroma} ${state.hue})`,
      `${format(lightness * 100, 0)}%`
    );
  });

  rampStops.forEach((lightness, index) => {
    const rgb = colorTools.hslToRgb(hslBase.hueDegrees, hslBase.saturation, lightness, 1);
    updateRampNode(
      rampNodes.hsl[index],
      rgbToHex(rgb),
      `${format(lightness * 100, 0)}%`
    );
  });
};

const updatePresetButtons = (activeKey) => {
  presetButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.preset === activeKey));
  });
};

const updateControls = () => {
  for (const input of controls) {
    const key = input.dataset.channel;
    if (key === 'chroma' && (state.chroma > Number(input.max) || document.activeElement !== input)) {
      input.max = String(Math.max(0.4, state.chroma));
    }
    input.value = key === 'alpha' ? state.alpha * 100 : state[key];
  }
};

const background = document.querySelector('[data-background]');
const contrast = document.querySelector('[data-contrast]');
const sample = document.querySelector('[data-sample]');
function renderContrast(rgb) {
  const ratio = colorTools.contrastRatio(rgb, background.value);
  const result = ratio >= 4.5 ? 'Pass' : ratio >= 3 ? 'Large text only' : 'Fail';
  contrast.textContent = `${(Math.floor(ratio * 100) / 100).toFixed(2)}∶1 · ${result}`;
  sample.style.backgroundColor = background.value;
  sample.style.color = currentFormats.rgb;
}
background.addEventListener('input', () => renderContrast(oklchToSrgb({ ...state, alpha: state.alpha, lightness: state.lightness / 100 })));

let rampKey = '';
let ramp = [];
function renderScale(color) {
  const key = `${color.chroma}/${color.hueDegrees}/${color.alpha}`;
  if (rampKey === key) return;
  rampKey = key;
  ramp = colorTools.scale(color);
  ramp.forEach(({ step, css }, index) => {
    let button = tokenCloud.children[index];
    if (!button) {
      button = document.createElement('button');
      button.append(document.createElement('span'), document.createElement('code'));
      button.addEventListener('click', () => {
        Object.assign(state, channels(colorTools.parseColorInput(ramp[index].css)));
        customColorChanged();
      });
      tokenCloud.append(button);
    }
    const hex = rgbToHex(colorTools.oklchToSrgb(colorTools.parseColorInput(css)));
    button.firstChild.style.backgroundColor = css;
    button.lastChild.textContent = hex;
    button.title = `${step} · ${css}`;
    button.setAttribute('aria-label', `Select shade ${step} · ${hex}`);
  });
}

const tracks = document.querySelectorAll('.control input');
const chromaTrack = document.querySelector('[data-channel="chroma"]');
let trackKey = '';
function renderTracks(color, hex) {
  const key = `${color.lightness}/${color.chroma}/${color.hueDegrees}/${chromaTrack.max}`;
  if (key === trackKey) return;
  trackKey = key;
  const solid = hex.slice(0, 7);
  for (const track of tracks) {
    const channel = track.dataset.channel;
    if (channel === 'hue') continue;
    if (channel === 'alpha') {
      track.style.setProperty('--track', `linear-gradient(to right, ${solid}00, ${solid})`);
      continue;
    }
    const max = channel === 'lightness' ? 1 : Number(track.max);
    const stops = Array.from({ length: 17 }, (_, i) =>
      rgbToHex(colorTools.oklchToSrgb({ ...color, alpha: 1, [channel]: i * max / 16 })));
    track.style.setProperty('--track', `linear-gradient(to right, ${stops.join(',')})`);
  }
}

const applyState = () => {
  const normalized = {
    alpha: state.alpha,
    chroma: state.chroma,
    hue: state.hue,
    lightness: state.lightness / 100,
  };

  const canonical = { ...normalized, hueDegrees: normalized.hue };
  const rgb = colorTools.oklchToSrgb(canonical);
  currentFormats = colorTools.colorFormats(canonical);
  const { oklch, hex } = currentFormats;
  scheduleAmbient();
  document.querySelector('[data-shared-swatch]').style.background = oklch;
  document.querySelector('[data-shared-color]').textContent = oklch;
  updateControls();
  renderWheel(canonical);
  renderConverter(canonical);
  renderScale(canonical);
  renderContrast(rgb);
  renderTracks(canonical, hex);

  selectors.name.textContent = state.name;
  selectors.hexHero.textContent = hex;
  selectors.previewSurface.style.backgroundColor = oklch;
  const ink = colorTools.contrastRatio(rgb, '#ffffff') >= 4.5 ? '#fff' : '#000';
  wheelValue.style.color = ink;
  // A compact illustration in the editor. The fields and CSS export keep full precision.
  const alpha = state.alpha < 1 ? ` / ${format(state.alpha * 100, 1)}%` : '';
  const compact = `oklch(${format(state.lightness, 1)}% ${format(state.chroma, 3)} ${format(state.hue, 1)}${alpha})`;
  selectors.code.textContent = compact;
  selectors.code.title = oklch;
  selectors.code.className = compact.length > 24 ? 'long-color' : '';
  selectors.codeColor.style.backgroundColor = oklch;
  selectors.codeInk.textContent = ink;
  selectors.inkSwatch.style.backgroundColor = ink;
  selectors.lightness.textContent = `${format(state.lightness, 1)}%`;
  selectors.chroma.textContent = format(state.chroma, 4);
  selectors.hue.textContent = `${format(state.hue, 2)}°`;
  selectors.alpha.textContent = `${format(state.alpha * 100, 2)}%`;

  if (comparisonVisible) renderRamps(colorTools.rgbToHsl(rgb));
};

const scheduleApplyState = () => {
  if (renderFrame !== 0) {
    return;
  }

  renderFrame = window.requestAnimationFrame(() => {
    renderFrame = 0;
    applyState();
  });
};

controls.forEach((input) => {
  input.addEventListener('input', () => {
    const key = input.dataset.channel;
    state[key] = Number(input.value) / (key === 'alpha' ? 100 : 1);
    customColorChanged();
  });
});

function choosePreset(button) {
  const key = button.dataset.preset;
  clearDraft();
  Object.assign(state, presets[key]);
  updatePresetButtons(key);
  applyState();
}

presetButtons.forEach((button, index) => {
  const preset = presets[button.dataset.preset];
  button.style.setProperty('--dot', `oklch(${preset.lightness}% ${preset.chroma} ${preset.hue})`);
  button.addEventListener('click', () => choosePreset(button));
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = presetButtons[(index + step + presetButtons.length) % presetButtons.length];
    next.focus({ preventScroll: true });
    choosePreset(next);
  });
});

// A horizontal swipe over the editor picks a preset. Vertical swipes still scroll the page.
const editor = document.querySelector('[data-editor]');
let swipeStart;
let swiped = false;
editor.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  swipeStart = event;
  swiped = false;
});
editor.addEventListener('pointercancel', () => { swipeStart = undefined; });
editor.addEventListener('pointerup', event => {
  if (event.pointerId !== swipeStart?.pointerId) return;
  const dx = event.clientX - swipeStart.clientX;
  const dy = event.clientY - swipeStart.clientY;
  swipeStart = undefined;
  if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
  const current = presetButtons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
  const index = current < 0 ? 0 : (current - Math.sign(dx) + presetButtons.length) % presetButtons.length;
  swiped = true;
  choosePreset(presetButtons[index]);
});
editor.addEventListener('click', event => {
  // Ignore the synthetic tap following a swipe, but allow keyboard activation.
  if (swiped && event.detail) event.stopPropagation();
}, true);

if (selectors.year) {
  selectors.year.textContent = String(new Date().getFullYear());
}

const formatInputs = [...document.querySelectorAll('[data-format-input]')];
const converterStatus = document.querySelector('[data-converter-status]');
let currentFormats = {};
let sampleKey = '';
let samples = [];
// Compare the rounded bytes people see in the table and in the readouts.
const deltaLabel = (after, before) => {
  const delta = Math.round(after) - Math.round(before);
  return `${delta >= 0 ? '+' : ''}${delta}`;
};
const channelNames = ['red', 'green', 'blue'];
const gamutMap = document.querySelector('[data-gamut-map]');
const gamutCanvas = document.querySelector('[data-gamut-canvas]');
const gamutContext = gamutCanvas.getContext('2d');
const gamutSpace = document.querySelector('[data-gamut-space]');
gamutSpace.addEventListener('change', scheduleApplyState);
let gamutCacheKey = '';
let gamutScale = 0.4;
let pendingRaster = null, rasterBusy = false, rasterWorker;
try {
  rasterWorker = new Worker(new URL('./gamut-worker.js?v=3', import.meta.url), { type: 'module' });
  rasterWorker.onmessage = ({ data }) => {
    rasterBusy = false;
    if (data.key === gamutCacheKey) drawRaster(data);
    sendRaster();
  };
  rasterWorker.onerror = () => {
    rasterWorker.terminate();
    rasterWorker = undefined;
    rasterBusy = false;
    gamutCacheKey = '';
    scheduleApplyState();
  };
} catch {
  // The same small raster also runs locally when module workers are unavailable.
}
if (!gamutContext) {
  document.querySelector('[data-raster-note]').textContent = 'Map shading unavailable. Coordinates, wheel and conversions still work.';
}
function drawRaster(data) {
  gamutContext.putImageData(new ImageData(data.pixels, data.width, data.height), 0, 0);
  document.querySelector('[data-map-boundary]').setAttribute('d', data.boundary);
  gamutMap.setAttribute('aria-busy', 'false');
}
function sendRaster() {
  // At most one running job and one latest request, including during fast drags.
  if (rasterBusy || !pendingRaster) return;
  if (rasterWorker) {
    rasterBusy = true;
    rasterWorker.postMessage(pendingRaster);
  } else {
    drawRaster(colorTools.gamutRaster(pendingRaster));
  }
  pendingRaster = null;
}
function renderGamutMap(color) {
  if (document.activeElement !== gamutMap || color.chroma > gamutScale) {
    gamutScale = Math.max(0.4, Math.ceil(Math.min(color.chroma, 1) * 10) / 10);
  }
  const p3 = gamutSpace.value === 'p3';
  const key = `${color.hueDegrees}/${gamutScale}/${p3}`;
  if (key !== gamutCacheKey && gamutContext) {
    gamutCacheKey = key;
    gamutMap.setAttribute('aria-busy', String(Boolean(rasterWorker)));
    pendingRaster = { key, p3, hue: color.hueDegrees, scale: gamutScale, width: gamutCanvas.width, height: gamutCanvas.height };
    sendRaster();
  }
  const inside = colorTools.isOklchInSrgbGamut(color);
  const boundaryC = inside ? color.chroma : colorTools.maxSrgbChroma(color.lightness, color.hueDegrees, color.chroma);
  const x = Math.min(1, color.chroma / gamutScale) * 256, y = (1 - color.lightness) * 176;
  const fallbackX = Math.min(color.chroma, boundaryC) / gamutScale * 256;
  for (const [selector, position] of [['[data-map-marker]', x], ['[data-map-fallback]', fallbackX]]) {
    const node = document.querySelector(selector); node.setAttribute('cx', position); node.setAttribute('cy', y);
  }
  const guide = document.querySelector('[data-map-guide]');
  guide.setAttribute('x1', x); guide.setAttribute('x2', fallbackX); guide.setAttribute('y1', y); guide.setAttribute('y2', y);
  document.querySelector('[data-map-scale]').textContent = `Vivid · C ${format(gamutScale)} →`;
  const status = document.querySelector('[data-map-status]');
  status.dataset.inside = String(inside);
  const gamut = inside ? 'In gamut (sRGB)' : colorTools.inP3(color) ? 'Outside sRGB · In Display P3' : 'Outside Display P3';
  status.textContent = gamut + (color.chroma > gamutScale ? ' · Marker at edge' : '');
  gamutMap.setAttribute('aria-label', `Lightness ${format(state.lightness)}%, chroma ${format(state.chroma, 4)}. ${gamut}`);
  document.querySelector('[data-fit-gamut]').disabled = inside;
  return boundaryC;
}
function customColorChanged() {
  clearDraft();
  state.name = 'Custom color'; updatePresetButtons(''); scheduleApplyState();
}
let mapRect;
function mapPointer(event) {
  const rect = mapRect;
  state.chroma = clamp((event.clientX - rect.left) / rect.width, 0, 1) * gamutScale;
  state.lightness = clamp(1 - (event.clientY - rect.top) / rect.height, 0, 1) * 100;
  customColorChanged();
}
gamutMap.addEventListener('pointerdown', (event) => { if (event.button !== 0) return; mapRect = gamutMap.getBoundingClientRect(); gamutMap.focus({ preventScroll: true }); gamutMap.setPointerCapture(event.pointerId); mapPointer(event); });
gamutMap.addEventListener('pointermove', (event) => { if (gamutMap.hasPointerCapture(event.pointerId)) mapPointer(event); });
gamutMap.addEventListener('pointerup', (event) => { if (gamutMap.hasPointerCapture(event.pointerId)) gamutMap.releasePointerCapture(event.pointerId); });
gamutMap.addEventListener('keydown', (event) => {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault(); const step = event.shiftKey ? 10 : 1;
  if (event.key === 'ArrowUp') state.lightness = Math.min(100, state.lightness + step);
  if (event.key === 'ArrowDown') state.lightness = Math.max(0, state.lightness - step);
  if (event.key === 'ArrowRight') state.chroma = Math.min(gamutScale, state.chroma + step * 0.001);
  if (event.key === 'ArrowLeft') state.chroma = Math.max(0, state.chroma - step * 0.001);
  customColorChanged();
});
document.querySelector('[data-fit-gamut]').addEventListener('click', () => {
  state.chroma = Math.min(state.chroma, colorTools.maxSrgbChroma(state.lightness / 100, state.hue, state.chroma)); customColorChanged();
});
const rgbChart = document.querySelector('.rgb-chart');
let chartRect;
function chartPointer(event) {
  const rect = chartRect;
  state.lightness = clamp(((event.clientX - rect.left) / rect.width * 600 - 50) / 500, 0, 1) * 100;
  customColorChanged();
}
rgbChart.addEventListener('pointerdown', (event) => { if (event.button !== 0) return; chartRect = rgbChart.getBoundingClientRect(); rgbChart.setPointerCapture(event.pointerId); chartPointer(event); });
rgbChart.addEventListener('pointermove', (event) => { if (rgbChart.hasPointerCapture(event.pointerId)) chartPointer(event); });
rgbChart.addEventListener('pointerup', (event) => { if (rgbChart.hasPointerCapture(event.pointerId)) rgbChart.releasePointerCapture(event.pointerId); });
const hueWheel = document.querySelector('[data-hue-wheel]');
const wheelMarker = document.querySelector('[data-wheel-marker]');
const wheelSwatch = document.querySelector('[data-wheel-swatch]');
const wheelValue = document.querySelector('[data-wheel-value]');
const wheelStops = Array.from({ length: 73 }, (_, i) => {
  const hue = i * 5;
  return `${rgbToHex(colorTools.oklchToSrgb({ lightness: .72, chroma: .14, hueDegrees: hue, alpha: 1 }))} ${hue}deg`;
});
hueWheel.style.background = `conic-gradient(${wheelStops.join(',')})`;
function renderWheel(color) {
  const angle = color.hueDegrees * Math.PI / 180;
  wheelMarker.style.left = `${50 + 42 * Math.sin(angle)}%`;
  wheelMarker.style.top = `${50 - 42 * Math.cos(angle)}%`;
  wheelSwatch.style.background = currentFormats.oklch;
  wheelValue.textContent = `${format(color.hueDegrees, 1)}°`;
  hueWheel.setAttribute('aria-valuenow', format(color.hueDegrees, 2));
  hueWheel.setAttribute('aria-valuetext', `${format(color.hueDegrees, 1)} degrees OKLCH hue`);
}
let wheelRect;
function wheelPointer(event) {
  const x = event.clientX - wheelRect.left - wheelRect.width / 2;
  const y = event.clientY - wheelRect.top - wheelRect.height / 2;
  if (Math.hypot(x, y) < wheelRect.width * .25) return;
  state.hue = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
  customColorChanged();
}
hueWheel.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  wheelRect = hueWheel.getBoundingClientRect();
  hueWheel.focus({ preventScroll: true }); hueWheel.setPointerCapture(event.pointerId); wheelPointer(event);
});
hueWheel.addEventListener('pointermove', (event) => { if (hueWheel.hasPointerCapture(event.pointerId)) wheelPointer(event); });
hueWheel.addEventListener('pointerup', (event) => { if (hueWheel.hasPointerCapture(event.pointerId)) hueWheel.releasePointerCapture(event.pointerId); });
hueWheel.addEventListener('keydown', (event) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const step = event.shiftKey ? 10 : 1;
  state.hue = event.key === 'Home' ? 0 : event.key === 'End' ? 359 : (state.hue + (['ArrowRight', 'ArrowUp'].includes(event.key) ? step : -step) + 360) % 360;
  customColorChanged();
});
// Populate the lab on first paint so a direct link to #install lands below it.
let comparisonVisible = true;
new IntersectionObserver(([entry]) => {
  comparisonVisible = entry.isIntersecting;
  if (comparisonVisible) scheduleApplyState();
}, { rootMargin: '150px' }).observe(oklchRamp);
let labVisible = true;
new IntersectionObserver(([entry]) => { labVisible = entry.isIntersecting; if (labVisible) scheduleApplyState(); }, { rootMargin: '150px' }).observe(document.querySelector('#lightness-lab'));
function renderConverter(color) {
  const fallbackC = renderGamutMap(color);
  document.querySelector('[data-original-preview]').style.backgroundColor = currentFormats.oklch;
  document.querySelector('[data-fallback-preview]').style.backgroundColor = currentFormats.rgb;
  document.querySelector('[data-fallback-change]').textContent = fallbackC < color.chroma
    ? `Chroma reduced from ${format(color.chroma, 4)} to ${format(fallbackC, 4)}. Lightness and hue stay fixed.`
    : 'This color fits sRGB without reducing chroma.';
  document.querySelector('[data-fallback-css]').textContent = `.brand {\n  color: ${currentFormats.rgb};\n  color: ${currentFormats.oklch};\n}`;
  document.querySelector('[data-lch-output]').value = colorTools.srgbFallbackLch(color);
  for (const input of formatInputs) {
    const value = currentFormats[input.dataset.formatInput];
    if (input !== draft && input.value !== value) input.value = value;
    if (input.title !== value) input.title = value;
  }
  if (!labVisible) return;
  document.querySelector('[data-lab-value]').textContent = `${format(state.lightness, 1)}%`;
  const key = `${color.chroma}/${color.hueDegrees}`;
  if (key !== sampleKey) {
    sampleKey = key;
    samples = colorTools.lightnessSamples(color);
    for (const channel of channelNames) {
      document.querySelector(`[data-rgb-curve="${channel}"]`).setAttribute('d', samples.map((s, i) => `${i ? 'L' : 'M'}${50 + s.lightness * 5},${205 - s[channel] / 255 * 180}`).join(' '));
    }
    document.querySelector('[data-experiment-ramp]').style.background = `linear-gradient(to right, ${samples.map((s) => s.hex).join(',')})`;
    const rows = samples.filter((s) => s.lightness % 10 === 0).map((s, i, stops) => {
      const row = document.createElement('tr');
      const delta = i ? channelNames.map((c) => deltaLabel(s[c], stops[i - 1][c])).join(' ') : '—';
      [`${s.lightness}%`, s.hex, channelNames.map((c) => Math.round(s[c])).join(' '), delta, s.inGamut ? 'Same' : 'Reduced'].forEach((text) => {
        const cell = document.createElement('td'); cell.textContent = text; row.append(cell);
      });
      return row;
    });
    document.querySelector('[data-lightness-table]').replaceChildren(...rows);
  }
  const rgb = colorTools.oklchToSrgb({ ...color, alpha: 1 });
  const previous = colorTools.oklchToSrgb({ ...color, lightness: Math.max(0, color.lightness - 0.1), alpha: 1 });
  const x = 50 + color.lightness * 500;
  const cursor = document.querySelector('[data-chart-cursor]');
  cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
  const beforeX = 50 + Math.max(0, color.lightness - 0.1) * 500;
  const beforeLine = document.querySelector('[data-chart-before]'); beforeLine.setAttribute('x1', beforeX); beforeLine.setAttribute('x2', beforeX);
  const band = document.querySelector('[data-chart-band]'); band.setAttribute('x', beforeX); band.setAttribute('width', x - beforeX);
  for (const [which, value, lightness] of [['before', previous, Math.max(0, state.lightness - 10)], ['after', rgb, state.lightness]]) {
    document.querySelector(`[data-compare-${which}]`).style.background = rgbToHex(value);
    document.querySelector(`[data-compare-${which}-label]`).textContent = `L ${format(lightness, 1)}%`;
    document.querySelector(`[data-compare-${which}-hex]`).textContent = rgbToHex(value);
  }
  document.querySelector('[data-channel-readouts]').replaceChildren(...channelNames.map((channel) => {
    const point = document.querySelector(`[data-channel-point="${channel}"]`);
    point.setAttribute('cx', x); point.setAttribute('cy', 205 - rgb[channel] * 180);
    const card = document.createElement('div'); card.className = `channel-readout ${channel}`;
    const label = document.createElement('span'); label.textContent = channel;
    const values = document.createElement('strong'); values.textContent = `${Math.round(previous[channel] * 255)} → ${Math.round(rgb[channel] * 255)}`;
    const delta = document.createElement('span'); delta.textContent = `Δ ${deltaLabel(rgb[channel] * 255, previous[channel] * 255)}`;
    card.append(label, values, delta);
    return card;
  }));
}
let draft;
const copyButtons = document.querySelectorAll('[data-copy-format], [data-share], [data-copy-scale], [data-copy-snippet]');
function clearDraft() {
  if (!draft) return;
  draft.removeAttribute('aria-invalid');
  draft.value = currentFormats[draft.dataset.formatInput];
  draft = undefined;
  converterStatus.textContent = '';
  for (const button of copyButtons) button.disabled = false;
}
function flushRender() {
  if (!renderFrame) return;
  cancelAnimationFrame(renderFrame);
  renderFrame = 0;
  applyState();
}
for (const input of formatInputs) {
  input.addEventListener('input', () => {
    if (draft !== input) clearDraft();
    draft = input;
    const parsed = colorTools.parseColorInput(input.value);
    for (const button of copyButtons) button.disabled = !parsed;
    input.setAttribute('aria-invalid', String(!parsed));
    converterStatus.textContent = parsed ? '' : 'Incomplete color. Press Escape to restore.';
    if (!parsed) return;
    Object.assign(state, channels(parsed), { name: 'Custom color' });
    updatePresetButtons('');
    scheduleApplyState();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (input.getAttribute('aria-invalid') !== 'true') input.blur();
    }
    if (event.key === 'Escape') { flushRender(); clearDraft(); input.select(); }
  });
  input.addEventListener('blur', () => {
    if (input === draft && input.getAttribute('aria-invalid') !== 'true') {
      flushRender();
      clearDraft();
    }
  });
}

const feedback = document.querySelector('[data-feedback]');
const manualCopy = document.querySelector('[data-manual-copy]');
let feedbackTimer;
async function copy(value, label) {
  clearTimeout(feedbackTimer);
  manualCopy.hidden = true;
  try {
    await navigator.clipboard.writeText(value);
    feedback.textContent = `${label} copied`;
  } catch {
    manualCopy.value = value;
    manualCopy.hidden = false;
    manualCopy.select();
    feedback.textContent = 'Clipboard unavailable. Copy the selected text.';
  }
  feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 2800);
}
manualCopy.addEventListener('blur', () => { manualCopy.hidden = true; });
for (const button of copyButtons) {
  button.addEventListener('click', () => {
    flushRender();
    const { copyFormat, copyScale } = button.dataset;
    if ('copySnippet' in button.dataset) return copy(document.querySelector('[data-fallback-css]').textContent, 'CSS');
    if (copyFormat) return copy(currentFormats[copyFormat], copyFormat.toUpperCase());
    if (copyScale) return copy(colorTools.tokens(ramp, copyScale === 'theme'), copyScale === 'theme' ? 'Tailwind theme' : 'CSS variables');
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('color', `oklch(${state.lightness}% ${state.chroma} ${state.hue} / ${state.alpha})`);
    url.hash = 'playground';
    return copy(url.href, 'Color link');
  });
}
const shared = colorTools.parseColorInput(new URLSearchParams(location.search).get('color') || '');
if (shared) Object.assign(state, channels(shared), { name: 'Shared color' });
updatePresetButtons(shared ? '' : 'cherry');
applyState();

// Native dialog keeps keyboard focus inside the gallery and supports Escape.
const screenshotsDialog = document.querySelector('#extension-screenshots');
const screenshotsTrigger = document.querySelector('[data-open-screenshots]');
const screenshotsTrack = document.querySelector('#screenshots-track');
const screenshots = document.querySelectorAll('#screenshots-track figure');
const previousScreenshot = document.querySelector('[data-previous-screenshot]');
const nextScreenshot = document.querySelector('[data-next-screenshot]');
const screenshotPosition = document.querySelector('[data-screenshot-position]');
let screenshotIndex = 0;

// Let native scrolling handle touch, trackpads and snapping. Reflect the
// visible slide in the controls without moving focus from the active button.
function syncScreenshot() {
  const width = screenshotsTrack.clientWidth;
  if (!width) return;
  const index = clamp(Math.round(screenshotsTrack.scrollLeft / width), 0, screenshots.length - 1);
  if (index === screenshotIndex) return;
  screenshotIndex = index;
  screenshots.forEach((slide, i) => slide.setAttribute('aria-hidden', String(i !== index)));
  previousScreenshot.setAttribute('aria-disabled', String(index === 0));
  nextScreenshot.setAttribute('aria-disabled', String(index === screenshots.length - 1));
  screenshotPosition.textContent = `${index + 1} of ${screenshots.length}`;
}
function moveScreenshot(step) {
  const target = screenshotIndex + step;
  if (target >= 0 && target < screenshots.length) {
    screenshotsTrack.scrollTo({ left: target * screenshotsTrack.clientWidth });
  }
}
screenshotsTrack.addEventListener('scroll', syncScreenshot, { passive: true });
previousScreenshot.addEventListener('click', () => moveScreenshot(-1));
nextScreenshot.addEventListener('click', () => moveScreenshot(1));
screenshotsDialog.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  moveScreenshot(event.key === 'ArrowLeft' ? -1 : 1);
});
screenshotsTrigger.addEventListener('click', () => {
  screenshotsDialog.showModal();
  screenshotsTrack.scrollTo({ left: 0, behavior: 'instant' });
  syncScreenshot();
});
document.querySelector('[data-close-screenshots]').addEventListener('click', () => screenshotsDialog.close());
screenshotsDialog.addEventListener('click', (event) => {
  const bounds = screenshotsDialog.getBoundingClientRect();
  if (event.target === screenshotsDialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) screenshotsDialog.close();
});
screenshotsDialog.addEventListener('close', () => screenshotsTrigger.focus({ preventScroll: true }));

// Keep browser-assisted conversions local. Never read the clipboard or change the editor.
async function registerColorTool() {
  const manager = window.toolManager?.registerTool ? window.toolManager : document.modelContext;
  if (!manager?.registerTool) return;
  const name = 'convert_css_color';
  const properties = {
    title: 'Convert a CSS color',
    description: 'Convert one numeric CSS color to OKLCH, Oklab, HEX, RGB, HSL and HWB. Reports when the RGB fallback needs gamut mapping.',
    inputSchema: {
      type: 'object', required: ['color'], additionalProperties: false,
      properties: { color: { type: 'string', maxLength: 256, description: 'One CSS color, e.g. #ff6347 or oklch(70% 0.2 140)' } },
    },
    annotations: { readOnlyHint: true },
  };
  const execute = async ({ color }) => {
    const value = typeof color === 'string' && color.length <= 256 && colorTools.parseColorInput(color);
    if (!value || !Object.values(value).every(Number.isFinite) || value.chroma > 1) {
      throw new Error('Use a numeric CSS color with OKLCH chroma up to 1.');
    }
    const result = { ...colorTools.colorFormats(value), inSrgb: colorTools.isOklchInSrgbGamut(value) };
    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
  };
  await manager.registerTool(manager === window.toolManager
    ? { name, naturalLanguageProperties: properties, execute }
    : { name, ...properties, execute });
}
registerColorTool().catch(error => console.warn('Browser color tool unavailable', error));
