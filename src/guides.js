import { brandScale, contrast, convertBatch, paletteCSS, steps, passingText } from './guide-tools.js';

const byId = id => document.querySelector('#' + id);
const note = document.querySelector('.copy-note');
const initialColor = new URLSearchParams(location.search).get('color');
const copyButtons = document.querySelectorAll('[data-copy]');

async function copy(text) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    note.textContent = 'Copied.';
  } catch {
    const fallback = document.createElement('textarea');
    fallback.readOnly = true;
    fallback.setAttribute('aria-label', 'Select and copy');
    fallback.value = text;
    note.replaceChildren('Copy the selected text.', fallback);
    fallback.select();
  }
}
copyButtons.forEach(button => button.addEventListener('click', () => copy(byId(button.dataset.copy).textContent)));

function resultRow({ hex, name, original, mapped }) {
  const row = document.createElement('div');
  row.className = 'result';
  const chip = document.createElement('div');
  chip.className = 'chip';
  for (const color of [original, hex]) {
    const half = document.createElement('span');
    half.style.backgroundColor = color;
    chip.append(half);
  }
  const info = document.createElement('div');
  const label = document.createElement('code');
  label.textContent = name || original;
  const gamut = document.createElement('small');
  gamut.textContent = mapped ? 'Chroma reduced' : 'In sRGB';
  info.append(label, gamut);
  const button = document.createElement('button');
  button.textContent = hex;
  button.setAttribute('aria-label', 'Copy ' + hex);
  button.addEventListener('click', () => copy(hex));
  row.append(chip, info, button);
  return row;
}

function startBatch() {
  const field = byId('source');
  if (initialColor && initialColor.length < 256) field.value = initialColor;
  const update = () => {
    note.textContent = '';
    const error = byId('batch-error');
    const link = byId('next-color');
    try {
      const { rows, output } = convertBatch(field.value);
      byId('converted').textContent = output;
      byId('results').replaceChildren(...rows.map(row => resultRow(row)));
      byId('summary').textContent = 'Select a HEX value to copy it. ' + rows.filter(item => item.mapped).length + ' of ' + rows.length + ' needed a gamut adjustment.';
      const first = rows[0];
      link.href = '/tailwind-palette/?color=' + encodeURIComponent(first.original);
      link.hidden = first.hex.length > 7;
      error.textContent = '';
    } catch (problem) {
      error.textContent = problem.message;
      byId('results').replaceChildren();
      byId('summary').textContent = '';
      byId('converted').textContent = '';
      link.hidden = true;
    }
    field.setAttribute('aria-invalid', String(!!error.textContent));
    copyButtons[0].disabled = !!error.textContent;
  };
  field.addEventListener('input', update);
  byId('reset').addEventListener('click', () => { field.value = field.defaultValue; update(); field.focus(); });
  update();
}

function showPair(shades, name, surface, ink, suggest) {
  note.textContent = '';
  const bg = shades[surface.selectedIndex];
  const fg = shades[ink.selectedIndex];
  byId('sample').style.backgroundColor = bg.preview;
  byId('sample').style.color = fg.preview;
  const ratio = contrast(bg, fg);
  const status = ratio >= 4.5 ? 'AA for normal text' : ratio >= 3 ? 'AA for large text only' : 'Below AA';
  byId('rating').textContent = (Math.floor(ratio * 100) / 100).toFixed(2) + ':1 · ' + status + ' · sRGB';
  const better = passingText(shades, bg, fg);
  suggest.hidden = !better;
  if (better) {
    suggest.value = better.step;
    suggest.textContent = 'Use ' + better.step + ' text for AA';
  }
  const classes = 'bg-' + name.value + '-' + bg.step + ' text-' + name.value + '-' + fg.step;
  byId('classes').textContent = classes;
  byId('markup').textContent = '<button class="' + classes + '">Save changes</button>';
}

function renderPalette(seed, name) {
  let shades;
  note.textContent = '';
  const error = byId('palette-error');
  let active = seed;
  try {
    shades = brandScale(seed.value);
    active = name;
    byId('theme').textContent = paletteCSS(shades, name.value);
    byId('ramp').replaceChildren(...shades.map(shade => {
      const button = document.createElement('button');
      const chip = document.createElement('span');
      chip.style.backgroundColor = shade.css;
      button.title = shade.css;
      button.setAttribute('aria-label', 'Copy shade ' + shade.step + ', ' + shade.css);
      button.append(chip, String(shade.step));
      button.addEventListener('click', () => copy(shade.css));
      return button;
    }));
    byId('palette-note').textContent = 'Pick a shade to copy its value. ' + (shades[5].mapped
      ? '500 is outside sRGB. The preview uses its sRGB fallback.' : '500 keeps your original color.');
    error.textContent = '';
  } catch (problem) {
    shades = undefined;
    error.textContent = problem.message;
    byId('ramp').replaceChildren();
    byId('palette-note').textContent = '';
    byId('markup').textContent = '';
    byId('theme').textContent = '';
    byId('classes').textContent = '';
  }
  for (const input of [seed, name]) input.setAttribute('aria-invalid', String(!!error.textContent && input === active));
  byId('generated').hidden = !!error.textContent;
  copyButtons.forEach(button => { button.disabled = !!error.textContent; });
  return shades;
}

function startPalette() {
  const seed = byId('seed');
  const name = byId('name');
  const surface = byId('surface');
  const ink = byId('ink');
  const suggest = byId('suggest');
  if (initialColor && initialColor.length < 256) seed.value = initialColor;
  for (const select of [surface, ink]) {
    for (const step of steps) select.add(new Option(String(step), String(step)));
  }
  surface.value = '700';
  ink.value = '50';
  let shades;
  const updatePair = () => showPair(shades, name, surface, ink, suggest);
  const update = () => {
    shades = renderPalette(seed, name);
    if (shades) updatePair();
  };
  for (const input of [seed, name]) input.addEventListener('input', update);
  for (const select of [ink, surface]) select.addEventListener('change', updatePair);
  suggest.addEventListener('click', () => {
    ink.value = suggest.value;
    updatePair();
    ink.focus();
  });
  byId('swap').addEventListener('click', () => {
    [ink.value, surface.value] = [surface.value, ink.value];
    updatePair();
  });
  update();
}

if (byId('source')) startBatch();
if (byId('seed')) startPalette();
