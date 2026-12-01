interface WeightSpec {
  name: string;
  weight: number;
  gensen: string;
}

const WEIGHT_SPECS: WeightSpec[] = [
  { name: 'Thin', weight: 100, gensen: 'GenSen EL' },
  { name: 'ExtraLight', weight: 200, gensen: 'GenSen EL' },
  { name: 'Light', weight: 300, gensen: 'GenSen L' },
  { name: 'Regular', weight: 400, gensen: 'GenSen R' },
  { name: 'Medium', weight: 500, gensen: 'GenSen M' },
  { name: 'SemiBold', weight: 600, gensen: 'GenSen M' },
  { name: 'Bold', weight: 700, gensen: 'GenSen B' },
  { name: 'ExtraBold', weight: 800, gensen: 'GenSen H' },
];

export function initWeightStaircase(): void {
  const listEl = document.getElementById('weight-list') as HTMLElement;
  const inputEl = document.getElementById('staircase-sample-input') as HTMLInputElement;

  const sampleEls: HTMLElement[] = [];

  for (const spec of WEIGHT_SPECS) {
    const row = document.createElement('div');
    row.className = 'weight-row';

    const meta = document.createElement('div');
    meta.className = 'weight-meta';
    meta.innerHTML = `
      <span class="weight-name">${spec.weight} ${spec.name}</span>
      <span class="weight-sub">${spec.gensen} · 0° / 10°</span>
    `;

    const upright = document.createElement('div');
    upright.className = 'weight-sample';
    upright.style.fontWeight = String(spec.weight);
    upright.textContent = inputEl.value;

    const italic = document.createElement('div');
    italic.className = 'weight-sample is-italic';
    italic.style.fontWeight = String(spec.weight);
    italic.textContent = inputEl.value;

    sampleEls.push(upright, italic);
    row.append(meta, upright, italic);
    listEl.appendChild(row);
  }

  inputEl.addEventListener('input', () => {
    const val = inputEl.value || '楓泉等寬 月 · Maple Mono NF GenSen';
    for (const el of sampleEls) {
      el.textContent = val;
    }
  });
}
