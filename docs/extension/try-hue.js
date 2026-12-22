const slider = document.querySelector('#hue');
const example = document.querySelector('#example');
function update() {
  const hue = slider.value;
  document.querySelector('#degrees').value = hue + '°';
  slider.setAttribute('aria-valuetext', hue + ' degrees');
  document.querySelector('#orchid').style.backgroundColor = 'oklch(73% 0.21 ' + hue + ')';
  document.querySelector('#tint').style.backgroundColor = 'oklch(90% 0.04 ' + hue + ' / 80%)';
  example.textContent = ':root {\n  --orchid: oklch(73% 0.21 ' + hue + ');\n  --tint: oklch(90% 0.04 ' + hue + ' / 80%);\n}';
  document.querySelector('#copy-example').textContent = 'Copy CSS';
}
slider.addEventListener('input', update);
slider.disabled = false;
document.querySelector('#reset-hue').addEventListener('click', () => { slider.value = '320'; update(); });
document.querySelector('#copy-example').addEventListener('click', async event => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(example.textContent);
    button.textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(example);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent = 'Copy selected CSS';
  }
});
update();
