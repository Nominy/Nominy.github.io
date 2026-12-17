// Interactive charts for the KL-VOI post. Markdown places
// <figure class="voi-chart" data-chart="v1|v2|v3|v4"> placeholders;
// mountVoiCharts() renders them. All numbers come directly from the verified
// JSON logs in axiom34/cot_voi/results/ and axiom34/huginn_eval/results/.

type KV = [string, string];
interface Tip {
  title: string;
  badge?: string;
  kv?: KV[];
  note?: string;
}
interface Anchor {
  x: number;
  top: number;
  bottom: number;
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function fragment(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

class Tips {
  readonly tip: HTMLDivElement;
  private owner: Element | null = null;
  private pointerType = 'mouse';

  constructor(private readonly fig: HTMLElement, id: string) {
    this.tip = document.createElement('div');
    this.tip.className = 'vc-tip';
    this.tip.id = id;
    this.tip.setAttribute('role', 'tooltip');
    fig.append(this.tip);

    document.addEventListener('pointerdown', (e) => {
      if (this.owner && !this.owner.contains(e.target as Node)) this.hide();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.hide();
    });
    window.addEventListener('resize', () => this.hide());
  }

  isOwner(el: Element) {
    return this.owner === el;
  }

  show(content: Tip, anchor: Anchor, owner: Element) {
    if (this.owner !== owner) this.hide();
    this.owner = owner;
    owner.classList.add('is-active');
    owner.closest('.vc-rows')?.classList.add('has-active');

    const kv = content.kv?.length
      ? `<dl>${content.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
      : '';
    this.tip.innerHTML =
      `<div class="vc-tip-title">${esc(content.title)}` +
      (content.badge ? ` <span class="vc-tip-badge">${esc(content.badge)}</span>` : '') +
      `</div>${kv}` +
      (content.note ? `<p class="vc-tip-note">${esc(content.note)}</p>` : '');
    this.place(anchor);
    this.tip.classList.add('is-shown');
  }

  hide() {
    if (!this.owner) return;
    this.owner.classList.remove('is-active');
    this.owner.closest('.vc-rows')?.classList.remove('has-active');
    this.owner = null;
    this.tip.classList.remove('is-shown');
  }

  place(a: Anchor) {
    const fr = this.fig.getBoundingClientRect();
    const tw = this.tip.offsetWidth;
    const th = this.tip.offsetHeight;
    const pad = 8;
    const gap = 10;
    const left = clamp(a.x - fr.left - tw / 2, pad, Math.max(pad, fr.width - tw - pad));
    const above = a.top - fr.top - th - gap;
    const below = a.bottom - fr.top + gap;
    const aboveFits = above >= pad && a.top - th - gap >= 0;
    const belowFits = below + th <= fr.height - pad;
    let top = aboveFits || !belowFits ? above : below;
    top = clamp(top, pad, Math.max(pad, fr.height - th - pad));
    this.tip.style.left = `${Math.round(left)}px`;
    this.tip.style.top = `${Math.round(top)}px`;
  }

  bind(el: HTMLElement, content: Tip) {
    const anchor = (clientX?: number): Anchor => {
      const r = el.getBoundingClientRect();
      return { x: clientX ?? r.left + r.width / 2, top: r.top, bottom: r.bottom };
    };
    el.addEventListener('pointerdown', (e) => {
      this.pointerType = e.pointerType;
    });
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') this.show(content, anchor(e.clientX), el);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && this.isOwner(el)) this.place(anchor(e.clientX));
    });
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && this.isOwner(el)) this.hide();
    });
    el.addEventListener('focus', () => {
      if (el.matches(':focus-visible')) this.show(content, anchor(), el);
    });
    el.addEventListener('blur', () => {
      if (this.isOwner(el)) this.hide();
    });
    el.addEventListener('click', (e) => {
      const keyboard = e.detail === 0;
      if (!keyboard && this.pointerType === 'mouse') return;
      if (this.isOwner(el)) this.hide();
      else this.show(content, anchor(), el);
    });
  }
}

// ---------------------------------------------------------------------------
// Chart V1: Layer depth vs. fixed token position AUROC (Qwen3.5-4B)
// ---------------------------------------------------------------------------

interface CurveSeries {
  name: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

const V1_VIEWS: Record<
  'layer' | 'ckpt',
  {
    title: string;
    sub: string;
    xLabels: string[];
    yMin: number;
    yMax: number;
    yTicks: number[];
    refLine?: number;
    series: CurveSeries[];
    foot?: string;
  }
> = {
  layer: {
    title: 'Probe AUROC by layer depth',
    sub: '32-token running average on Qwen3.5-4B (32 layers total)',
    xLabels: ['L16', 'L20', 'L24', 'L28', 'L32'],
    yMin: 0.50,
    yMax: 0.82,
    yTicks: [0.55, 0.65, 0.75],
    series: [
      { name: 'GSM8K', color: 'var(--accent)', values: [0.7934, 0.7844, 0.7650, 0.7569, 0.7492] },
      { name: 'ARC-C', color: 'var(--vc-blue)', values: [0.6853, 0.6808, 0.6418, 0.6068, 0.5475] },
      { name: 'MATH-500 (unseen)', color: 'var(--vc-green)', values: [0.6259, 0.6181, 0.6351, 0.6248, 0.6008] },
      { name: 'SQuAD 2.0', color: 'var(--vc-amber)', values: [0.6030, 0.6331, 0.6303, 0.6199, 0.6053] },
    ],
    foot: 'Single-token L32 before averaging scored 0.465 on ARC-C and 0.479 on SQuAD 2.0.',
  },
  ckpt: {
    title: 'AUROC at fixed token count',
    sub: 'Evaluated at one fixed token count at a time',
    xLabels: ['64', '128', '192', '256', '384', '512'],
    yMin: 0.20,
    yMax: 1.02,
    yTicks: [0.25, 0.50, 0.75, 1.0],
    refLine: 0.5,
    series: [
      { name: 'KL-VOI (ARC-C)', color: 'var(--vc-blue)', values: [0.5045, 0.4784, 0.8129, 0.9474, 0.9423, 0.9730] },
      { name: 'KL-VOI (GSM8K)', color: 'var(--accent)', values: [0.7126, 0.5078, 0.5725, 0.7432, 0.7051, 0.7652] },
      { name: 'KL-VOI (SQuAD 2.0)', color: 'var(--vc-amber)', values: [0.6772, 0.4442, 0.5568, 0.6025, 0.7574, 0.7727] },
      { name: 'Token entropy (GSM8K)', color: 'var(--vc-warn)', dashed: true, values: [0.5704, 0.5280, 0.5841, 0.2919, 0.3234, 0.3803] },
    ],
    foot: 'Dashed line is 0.50 (coin flip).',
  },
};

function renderV1(fig: HTMLElement, tips: Tips) {
  let mode: 'layer' | 'ckpt' = 'layer';

  const card = fragment(`
    <div class="vc-card">
      <div class="vc-head">
        <div>
          <div class="vc-title"></div>
          <div class="vc-sub"></div>
        </div>
        <span class="vc-pill">higher = better</span>
      </div>
      <div class="vc-tabs" role="tablist">
        <button type="button" class="vc-tab is-selected" data-mode="layer">By layer (L16–L32)</button>
        <button type="button" class="vc-tab" data-mode="ckpt">Fixed token (64–512)</button>
      </div>
      <div class="vc-legend"></div>
      <div class="vc-curve"></div>
      <div class="vc-foot"></div>
    </div>
  `);
  fig.append(card);

  const titleEl = card.querySelector('.vc-title') as HTMLElement;
  const subEl = card.querySelector('.vc-sub') as HTMLElement;
  const legEl = card.querySelector('.vc-legend') as HTMLElement;
  const curveEl = card.querySelector('.vc-curve') as HTMLElement;
  const footEl = card.querySelector('.vc-foot') as HTMLElement;

  const draw = () => {
    tips.hide();
    const v = V1_VIEWS[mode];
    titleEl.textContent = v.title;
    subEl.textContent = v.sub;
    footEl.textContent = v.foot ?? '';
    footEl.style.display = v.foot ? '' : 'none';
    legEl.innerHTML = v.series
      .map(
        (s) =>
          `<span class="vc-key"><i class="${s.dashed ? 'vc-key-dash' : 'vc-key-dot'}" style="${
            s.dashed ? `border-top-color:${s.color}` : `background:${s.color}`
          }"></i>${esc(s.name)}</span>`,
      )
      .join('');

    const W = Math.max(320, Math.round(curveEl.getBoundingClientRect().width || 620));
    const H = 225;
    const padL = 40;
    const padR = 16;
    const padT = 12;
    const padB = 30;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const n = v.xLabels.length;
    const xAt = (i: number) => padL + (pw * i) / (n - 1);
    const yAt = (val: number) => padT + ph * (1 - (val - v.yMin) / (v.yMax - v.yMin));

    const grid = v.yTicks
      .map(
        (yt) =>
          `<line class="vc-grid" x1="${padL}" x2="${W - padR}" y1="${yAt(yt).toFixed(1)}" y2="${yAt(yt).toFixed(1)}" />` +
          `<text class="vc-tick" x="${padL - 8}" y="${(yAt(yt) + 4).toFixed(1)}" text-anchor="end">${yt.toFixed(2)}</text>`,
      )
      .join('');

    const ref =
      v.refLine !== undefined
        ? `<line class="vc-refsvg" x1="${padL}" x2="${W - padR}" y1="${yAt(v.refLine).toFixed(1)}" y2="${yAt(v.refLine).toFixed(1)}" />`
        : '';

    const xTicks = v.xLabels
      .map(
        (xl, i) =>
          `<text class="vc-tick" x="${xAt(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(xl)}</text>`,
      )
      .join('');

    const lines = v.series
      .map((s) => {
        const d = s.values.map((val, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(val).toFixed(1)}`).join(' ');
        const pts = s.values
          .map(
            (val, i) =>
              `<circle class="vc-pt" cx="${xAt(i).toFixed(1)}" cy="${yAt(val).toFixed(1)}" r="4" fill="${s.color}" />`,
          )
          .join('');
        return `<path class="vc-line${s.dashed ? ' vc-line--dashed' : ''}" d="${d}" stroke="${s.color}" />${pts}`;
      })
      .join('');

    curveEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(v.title)}">
        ${grid}${ref}${xTicks}
        <line class="vc-guide" x1="0" x2="0" y1="${padT}" y2="${H - padB}" />
        ${lines}
      </svg>
    `;

    const svg = curveEl.querySelector('svg') as SVGSVGElement;
    const guide = svg.querySelector('.vc-guide') as SVGLineElement;

    const showIdx = (idx: number) => {
      const gx = xAt(idx);
      guide.setAttribute('x1', gx.toFixed(1));
      guide.setAttribute('x2', gx.toFixed(1));
      const sr = svg.getBoundingClientRect();
      const kv: KV[] = v.series.map((s) => [s.name, s.values[idx].toFixed(4)]);
      tips.show(
        { title: `${mode === 'layer' ? 'Layer ' : 'Token '}${v.xLabels[idx]}`, kv },
        { x: sr.left + (gx / W) * sr.width, top: sr.top + padT, bottom: sr.bottom - padB },
        svg,
      );
    };

    const pickIdx = (clientX: number) => {
      const sr = svg.getBoundingClientRect();
      const rel = clamp(((clientX - sr.left) / sr.width) * W - padL, 0, pw);
      return clamp(Math.round((rel / pw) * (n - 1)), 0, n - 1);
    };

    svg.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') showIdx(pickIdx(e.clientX));
    });
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') tips.hide();
    });
    svg.addEventListener('click', (e) => {
      showIdx(pickIdx(e.clientX));
    });
  };

  card.querySelectorAll<HTMLButtonElement>('.vc-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode as 'layer' | 'ckpt';
      card.querySelectorAll('.vc-tab').forEach((b) => b.classList.toggle('is-selected', b === btn));
      draw();
    });
  });

  draw();
  window.addEventListener('resize', draw);
}

// ---------------------------------------------------------------------------
// Chart V2: Qwen3.5-4B offline honest AUC & training target ablation
// ---------------------------------------------------------------------------

interface BarRow {
  label: string;
  sub?: string;
  val: number;
  kind: 'hero' | 'blue' | 'green' | 'amber' | 'bar' | 'warn';
  badge: string;
  note: string;
}

const V2_TABS: { id: string; label: string; min: number; max: number; ref: number; refLabel: string; rows: BarRow[] }[] = [
  {
    id: 'macro',
    label: '4-bench macro',
    min: 0.64,
    max: 0.705,
    ref: 0.6659,
    refLabel: 'fixed 0.666',
    rows: [
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.6932, kind: 'hero', badge: '#1', note: 'Linear probe on layers 16–28, read directly during thinking.' },
      { label: 'EAT', sub: 'cache fork', val: 0.6915, kind: 'blue', badge: '+8 tok/check', note: 'Pauses and checks answer entropy at every checkpoint.' },
      { label: 'DEER', sub: 'cache fork', val: 0.6802, kind: 'green', badge: '+20 tok/check', note: 'Decodes 16-token trial answers at checkpoints.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.6716, kind: 'amber', badge: '+8 tok/check', note: 'Step-to-step answer KL across checkpoints.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.6659, kind: 'bar', badge: 'baseline', note: 'Same token cap on every question.' },
      { label: 'Cue words', sub: 'single pass', val: 0.6638, kind: 'bar', badge: 'surface', note: 'Stops on words like Wait, Check, Therefore.' },
      { label: 'ES-CoT', sub: 'cache fork', val: 0.6602, kind: 'warn', badge: '+20 tok/check', note: 'Stops when trial answers stop changing.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.6570, kind: 'warn', badge: 'baseline', note: 'Next-token entropy during thinking.' },
    ],
  },
  {
    id: 'math500',
    label: 'MATH-500 (unseen)',
    min: 0.34,
    max: 0.42,
    ref: 0.3556,
    refLabel: 'fixed 0.356',
    rows: [
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.4009, kind: 'hero', badge: '#1 (p = 0.008)', note: 'Unseen during probe training; +4.5 points over Fixed Budget.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.3958, kind: 'warn', badge: 'single pass', note: 'Okay on pure math, weak on GSM8K and SQuAD.' },
      { label: 'Cue words', sub: 'single pass', val: 0.3903, kind: 'bar', badge: 'surface', note: 'Surface stop cues.' },
      { label: 'EAT', sub: 'cache fork', val: 0.3847, kind: 'blue', badge: '+8 tok/check', note: 'Answer entropy with cache forking.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.3812, kind: 'amber', badge: '+8 tok/check', note: 'Step KL with cache forking.' },
      { label: 'DEER', sub: 'cache fork', val: 0.3686, kind: 'green', badge: '+20 tok/check', note: 'Trial-answer confidence.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.3556, kind: 'bar', badge: 'baseline', note: 'Uniform token budget.' },
    ],
  },
  {
    id: 'gsm8k',
    label: 'GSM8K',
    min: 0.54,
    max: 0.70,
    ref: 0.6471,
    refLabel: 'fixed 0.647',
    rows: [
      { label: 'EAT', sub: 'cache fork', val: 0.6790, kind: 'blue', badge: '+8 tok/check', note: 'Edges KL-VOI slightly offline, paying cache-fork cost.' },
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.6728, kind: 'hero', badge: 'single pass', note: '+11.3 points over Token Entropy, +5.6 over Dynasor.' },
      { label: 'DEER', sub: 'cache fork', val: 0.6536, kind: 'green', badge: '+20 tok/check', note: 'Trial-answer confidence.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.6471, kind: 'bar', badge: 'baseline', note: 'Uniform token cap.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.6173, kind: 'amber', badge: '+8 tok/check', note: 'Step KL.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.5602, kind: 'warn', badge: 'baseline', note: 'Per-token entropy.' },
    ],
  },
  {
    id: 'arc',
    label: 'ARC-C',
    min: 0.90,
    max: 0.945,
    ref: 0.9175,
    refLabel: 'fixed 0.918',
    rows: [
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.9364, kind: 'hero', badge: '#1', note: 'Qwen3.5-4B already reaches 93.3% accuracy by 64 tokens.' },
      { label: 'Cue words', sub: 'single pass', val: 0.9333, kind: 'bar', badge: 'surface', note: 'Surface stop words.' },
      { label: 'EAT', sub: 'cache fork', val: 0.9301, kind: 'blue', badge: '+8 tok/check', note: 'Answer entropy.' },
      { label: 'DEER', sub: 'cache fork', val: 0.9295, kind: 'green', badge: '+20 tok/check', note: 'Trial-answer confidence.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.9241, kind: 'amber', badge: '+8 tok/check', note: 'Step KL.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.9175, kind: 'bar', badge: 'baseline', note: 'Uniform budget.' },
    ],
  },
  {
    id: 'squad',
    label: 'SQuAD 2.0',
    min: 0.73,
    max: 0.78,
    ref: 0.7433,
    refLabel: 'fixed 0.743',
    rows: [
      { label: 'EAT', sub: 'cache fork', val: 0.7722, kind: 'blue', badge: '+8 tok/check', note: '30 answerable + 30 unanswerable questions.' },
      { label: 'DEER', sub: 'cache fork', val: 0.7692, kind: 'green', badge: '+20 tok/check', note: 'Trial-answer confidence.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.7640, kind: 'amber', badge: '+8 tok/check', note: 'Step KL.' },
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.7628, kind: 'hero', badge: 'single pass', note: 'Beats Fixed Budget (+2.0 points) in a single forward pass.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.7511, kind: 'warn', badge: 'baseline', note: 'Gets stuck on unanswerable prompts.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.7433, kind: 'bar', badge: 'baseline', note: 'Uniform cap.' },
    ],
  },
  {
    id: 'targets',
    label: 'Training targets',
    min: 0.65,
    max: 0.705,
    ref: 0.6659,
    refLabel: 'fixed 0.666',
    rows: [
      { label: 'KL-VOI target', sub: 'self-supervised', val: 0.6932, kind: 'hero', badge: 'MATH: 0.401', note: 'Same layers 16–28 features, predicting answer KL gap.' },
      { label: 'Binary change', sub: 'self-supervised', val: 0.6915, kind: 'blue', badge: 'MATH: 0.406', note: 'Predicting if the top answer changes.' },
      { label: 'Gold-label flip', sub: 'supervised', val: 0.6882, kind: 'green', badge: 'MATH: 0.406', note: 'Trained with ground-truth answers; noisier than soft KL.' },
      { label: 'EAT entropy target', sub: 'self-supervised', val: 0.6838, kind: 'amber', badge: 'MATH: 0.377', note: 'Predicting EAT entropy drops 2.4 points on MATH-500.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.6659, kind: 'bar', badge: 'MATH: 0.356', note: 'Uniform cap.' },
    ],
  },
];

function renderV2(fig: HTMLElement, tips: Tips) {
  let tabId = 'macro';

  const card = fragment(`
    <div class="vc-card">
      <div class="vc-head">
        <div>
          <div class="vc-title">Qwen3.5-4B offline benchmarks</div>
          <div class="vc-sub">Area under accuracy-vs-tokens curve (cache-forkers pay for extra probe tokens)</div>
        </div>
        <span class="vc-pill">higher = better</span>
      </div>
      <div class="vc-tabs" role="tablist">
        ${V2_TABS.map((t, i) => `<button type="button" class="vc-tab${i === 0 ? ' is-selected' : ''}" data-tab="${t.id}">${esc(t.label)}</button>`).join('')}
      </div>
      <div class="vc-axis"><span></span><span class="vc-axis-plot"></span><span></span></div>
      <div class="vc-rows"></div>
      <div class="vc-foot">Oracle upper bound (exact KL): 0.7314 macro (0.4661 MATH-500).</div>
    </div>
  `);
  fig.append(card);

  const axisPlot = card.querySelector('.vc-axis-plot') as HTMLElement;
  const rowsEl = card.querySelector('.vc-rows') as HTMLElement;

  const draw = () => {
    tips.hide();
    const tab = V2_TABS.find((t) => t.id === tabId)!;
    const pct = (v: number) => clamp(((v - tab.min) / (tab.max - tab.min)) * 100, 2, 100).toFixed(2);
    const refPct = pct(tab.ref);

    axisPlot.innerHTML = `<span class="vc-ref" style="left:${refPct}%">${esc(tab.refLabel)}</span>`;
    rowsEl.innerHTML =
      `<div class="vc-overlay"><i style="left:${refPct}%"></i></div>` +
      tab.rows
        .map(
          (r, i) => `
          <button type="button" class="vc-row vc-k-${r.kind}${r.kind === 'hero' ? ' is-hero' : ''}" data-i="${i}">
            <span class="vc-label">${esc(r.label)}${r.sub ? `<span class="vc-sublabel">${esc(r.sub)}</span>` : ''}</span>
            <span class="vc-track"><span class="vc-bar" style="width:${pct(r.val)}%"></span></span>
            <span class="vc-val">${r.val.toFixed(4)}</span>
          </button>`,
        )
        .join('');

    rowsEl.querySelectorAll<HTMLElement>('.vc-row').forEach((el) => {
      const r = tab.rows[Number(el.dataset.i)];
      const delta = r.val - tab.ref;
      tips.bind(el, {
        title: r.label,
        badge: r.badge,
        kv: [
          ['AUC', r.val.toFixed(4)],
          ['vs Fixed Budget', `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(4)}`],
        ],
        note: r.note,
      });
    });
  };

  card.querySelectorAll<HTMLButtonElement>('.vc-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabId = btn.dataset.tab!;
      card.querySelectorAll('.vc-tab').forEach((b) => b.classList.toggle('is-selected', b === btn));
      draw();
    });
  });

  draw();
}

// ---------------------------------------------------------------------------
// Chart V3: Live GPU wall-clock decoding (RTX 5060 Ti 16GB)
// ---------------------------------------------------------------------------

interface LiveArm {
  label: string;
  kind: 'hero' | 'warn' | 'blue' | 'bar';
  sec: number;
  acc: number;
  toks: number;
  speedTag?: string;
  note: string;
}

const V3_TASKS: { id: string; label: string; n: string; maxSec: number; speedup: string; arms: LiveArm[] }[] = [
  {
    id: 'macro',
    label: '4-bench macro',
    n: '46 queries',
    maxSec: 85,
    speedup: '2.00x faster',
    arms: [
      { label: 'KL-VOI', kind: 'hero', sec: 39.94, acc: 67.1, toks: 430.4, speedTag: '2.0x', note: '1,837s total vs 3,679s full. Higher accuracy than letting it finish.' },
      { label: 'Fixed budget', kind: 'warn', sec: 39.70, acc: 62.5, toks: 427.5, note: 'Time-matched uniform budget drops 4.6 points.' },
      { label: 'EAT (fork)', kind: 'blue', sec: 45.06, acc: 67.1, toks: 474.5, note: '2,073s total (1.13x slower than KL-VOI) from cache-fork checks.' },
      { label: 'Full Qwen3.5', kind: 'bar', sec: 79.97, acc: 65.8, toks: 870.5, note: '3,679s total. Overthinking on SQuAD drags accuracy down.' },
    ],
  },
  {
    id: 'arc',
    label: 'ARC-C',
    n: '12 queries',
    maxSec: 65,
    speedup: '8.16x faster',
    arms: [
      { label: 'KL-VOI', kind: 'hero', sec: 7.16, acc: 83.3, toks: 74.7, speedTag: '8.2x', note: 'Stops around 75 thinking tokens on easy multiple choice.' },
      { label: 'Fixed budget', kind: 'warn', sec: 7.18, acc: 83.3, toks: 75.0, note: 'Matched to 75 tokens.' },
      { label: 'EAT (fork)', kind: 'blue', sec: 12.92, acc: 91.7, toks: 133.3, note: '1.80x slower than KL-VOI.' },
      { label: 'Full Qwen3.5', kind: 'bar', sec: 58.42, acc: 100.0, toks: 635.4, note: '635 thinking tokens per easy question.' },
    ],
  },
  {
    id: 'squad',
    label: 'SQuAD 2.0 unans',
    n: '10 queries',
    maxSec: 90,
    speedup: '2.51x (+30pp)',
    arms: [
      { label: 'KL-VOI', kind: 'hero', sec: 32.21, acc: 60.0, toks: 345.6, speedTag: '2.5x', note: 'Stops before the model talks itself into hallucinating.' },
      { label: 'Fixed budget', kind: 'warn', sec: 32.03, acc: 50.0, toks: 346.0, note: 'Matched 346 tokens.' },
      { label: 'EAT (fork)', kind: 'blue', sec: 41.38, acc: 60.0, toks: 436.5, note: 'Same 60% accuracy, 1.28x slower.' },
      { label: 'Full Qwen3.5', kind: 'bar', sec: 80.97, acc: 30.0, toks: 874.8, note: 'Overthinks for 875 tokens and cuts accuracy in half.' },
    ],
  },
  {
    id: 'gsm8k',
    label: 'GSM8K',
    n: '12 queries',
    maxSec: 95,
    speedup: '1.57x faster',
    arms: [
      { label: 'KL-VOI', kind: 'hero', sec: 55.50, acc: 83.3, toks: 608.0, speedTag: '1.6x', note: '1.57x faster than full.' },
      { label: 'Fixed budget', kind: 'warn', sec: 54.68, acc: 83.3, toks: 595.9, note: 'Matched budget.' },
      { label: 'EAT (fork)', kind: 'blue', sec: 52.61, acc: 83.3, toks: 554.7, note: 'Similar speed and accuracy on GSM8K.' },
      { label: 'Full Qwen3.5', kind: 'bar', sec: 87.01, acc: 91.7, toks: 947.8, note: 'Full 948 thinking tokens.' },
    ],
  },
  {
    id: 'math500',
    label: 'MATH-500 unseen',
    n: '12 queries',
    maxSec: 100,
    speedup: '1.47x (+8.4pp vs EAT)',
    arms: [
      { label: 'KL-VOI', kind: 'hero', sec: 63.60, acc: 41.7, toks: 693.3, speedTag: '1.5x', note: 'Spends 9.3x more tokens than on ARC-C, keeping full accuracy.' },
      { label: 'Fixed budget', kind: 'warn', sec: 63.62, acc: 33.3, toks: 693.0, note: '8.4 points lower at the exact same speed.' },
      { label: 'EAT (fork)', kind: 'blue', sec: 72.71, acc: 33.3, toks: 773.3, note: 'Slower and 8.4 points lower on unseen MATH-500.' },
      { label: 'Full Qwen3.5', kind: 'bar', sec: 93.67, acc: 41.7, toks: 1024.0, note: 'Hits the 1024-token cap on every problem.' },
    ],
  },
];

function renderV3(fig: HTMLElement, tips: Tips) {
  let taskId = 'macro';

  const card = fragment(`
    <div class="vc-card">
      <div class="vc-head">
        <div>
          <div class="vc-title">Live GPU decoding on Qwen3.5-4B</div>
          <div class="vc-sub">Single RTX 5060 Ti 16GB · same threshold on all 4 tasks · 10.95 vs 10.90 tok/s (0% overhead)</div>
        </div>
        <span class="vc-pill vc-speed-pill">2.00x faster</span>
      </div>
      <div class="vc-tabs" role="tablist">
        ${V3_TASKS.map((t, i) => `<button type="button" class="vc-tab${i === 0 ? ' is-selected' : ''}" data-task="${t.id}">${esc(t.label)}</button>`).join('')}
      </div>
      <div class="vc-split">
        <div class="vc-card-inner">
          <div class="vc-split-title">Time per query (shorter = faster)</div>
          <div class="vc-rows vc-rows-lat"></div>
        </div>
        <div class="vc-card-inner">
          <div class="vc-split-title">Accuracy (longer = better)</div>
          <div class="vc-rows vc-rows-acc"></div>
        </div>
      </div>
    </div>
  `);
  fig.append(card);

  const pillEl = card.querySelector('.vc-speed-pill') as HTMLElement;
  const latEl = card.querySelector('.vc-rows-lat') as HTMLElement;
  const accEl = card.querySelector('.vc-rows-acc') as HTMLElement;

  const draw = () => {
    tips.hide();
    const task = V3_TASKS.find((t) => t.id === taskId)!;
    pillEl.textContent = task.speedup;

    const buildRows = (container: HTMLElement, metric: 'sec' | 'acc') => {
      container.innerHTML = task.arms
        .map((a, i) => {
          const w = metric === 'sec' ? clamp((a.sec / task.maxSec) * 100, 3, 100) : clamp(a.acc, 3, 100);
          const txt = metric === 'sec' ? `${a.sec.toFixed(1)}s` : `${a.acc.toFixed(1)}%`;
          return `
            <button type="button" class="vc-row vc-k-${a.kind}${a.kind === 'hero' ? ' is-hero' : ''}" data-i="${i}">
              <span class="vc-label">${esc(a.label)}</span>
              <span class="vc-track"><span class="vc-bar" style="width:${w.toFixed(1)}%"></span></span>
              <span class="vc-val">${txt}</span>
            </button>`;
        })
        .join('');

      container.querySelectorAll<HTMLElement>('.vc-row').forEach((el) => {
        const a = task.arms[Number(el.dataset.i)];
        tips.bind(el, {
          title: `${a.label} · ${task.label}`,
          badge: a.speedTag ? `${a.speedTag} vs full` : task.n,
          kv: [
            ['Time', `${a.sec.toFixed(2)} s / query`],
            ['Accuracy', `${a.acc.toFixed(1)}%`],
            ['Thinking tokens', `${a.toks.toFixed(1)}`],
          ],
          note: a.note,
        });
      });
    };

    buildRows(latEl, 'sec');
    buildRows(accEl, 'acc');
  };

  card.querySelectorAll<HTMLButtonElement>('.vc-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      taskId = btn.dataset.task!;
      card.querySelectorAll('.vc-tab').forEach((b) => b.classList.toggle('is-selected', b === btn));
      draw();
    });
  });

  draw();
}

// ---------------------------------------------------------------------------
// Chart V4: Vertical looping (Huginn-3.5B) & Short CoT (Qwen3-4B-Instruct)
// ---------------------------------------------------------------------------

const V4_TABS: {
  id: string;
  label: string;
  title: string;
  sub: string;
  pill: string;
  min: number;
  max: number;
  ref: number;
  refLabel: string;
  fmt: (v: number) => string;
  rows: BarRow[];
}[] = [
  {
    id: 'huginn',
    label: 'Huginn-3.5B (8 loops)',
    title: 'Vertical looping on Huginn-3.5B',
    sub: 'FineWeb validation loss at 8 loops on average (shorter bar = lower loss = better)',
    pill: 'lower = better',
    min: 2.935,
    max: 3.115,
    ref: 2.9571,
    refLabel: 'fixed 8 loops (2.9571)',
    fmt: (v) => v.toFixed(4),
    rows: [
      { label: 'KL-VOI', sub: '#1 lowest loss', val: 2.9523, kind: 'hero', badge: '#1', note: '5.4M head trained 7 min on FineWeb, reading loop state directly.' },
      { label: 'Step-KL', sub: 'runs output head', val: 2.9536, kind: 'blue', badge: 'extra cost', note: 'Runs the full vocabulary head at every loop step.' },
      { label: 'LatentDiff', sub: 'Huginn default', val: 2.9537, kind: 'green', badge: 'hidden state', note: 'Token difficulty AUROC is only 0.444 vs KL-VOI 0.710.' },
      { label: 'Fixed 8 loops', sub: 'uniform', val: 2.9571, kind: 'bar', badge: 'baseline', note: 'Same 8 loops on every token.' },
      { label: 'Marginal KL-VOI', sub: '1-step only', val: 2.9657, kind: 'amber', badge: 'myopic', note: 'Predicting next-step KL instead of full-horizon KL hurts.' },
      { label: 'Random halting', sub: 'baseline', val: 3.0798, kind: 'bar', badge: 'random', note: 'Random loop counts averaging 8.' },
      { label: 'Entropy', sub: 'runs output head', val: 3.0976, kind: 'warn', badge: 'worst', note: 'Wastes loops on high-entropy unresolvable tokens.' },
    ],
  },
  {
    id: 'q3_arc',
    label: 'Qwen3-4B ARC-C',
    title: 'Pure Transformer: Qwen3-4B-Instruct (ARC-C)',
    sub: '36-layer pure attention Transformer, zero-shot ARC-Challenge AUC',
    pill: 'higher = better',
    min: 0.83,
    max: 0.905,
    ref: 0.8507,
    refLabel: 'fixed 0.851',
    fmt: (v) => v.toFixed(4),
    rows: [
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.8921, kind: 'hero', badge: '#1', note: 'Same middle-layer probe setup on a standard attention Transformer.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.8750, kind: 'warn', badge: 'single pass', note: 'Next-token entropy.' },
      { label: 'EAT', sub: 'cache fork', val: 0.8703, kind: 'blue', badge: 'fork', note: 'Answer entropy.' },
      { label: 'Dynasor', sub: 'cache fork', val: 0.8678, kind: 'amber', badge: 'fork', note: 'Step KL.' },
      { label: 'DEER', sub: 'cache fork', val: 0.8647, kind: 'green', badge: 'fork', note: 'Trial-answer confidence.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.8507, kind: 'bar', badge: 'baseline', note: 'Uniform cap.' },
    ],
  },
  {
    id: 'q3_gsm',
    label: 'Qwen3-4B GSM8K (short CoT)',
    title: 'Short direct math on Qwen3-4B-Instruct',
    sub: 'Short ~287-token direct math answers: cache-forkers win here',
    pill: 'higher = better',
    min: 0.56,
    max: 0.70,
    ref: 0.5982,
    refLabel: 'fixed 0.598',
    fmt: (v) => v.toFixed(4),
    rows: [
      { label: 'Dynasor', sub: 'cache fork', val: 0.6840, kind: 'amber', badge: '#1 here', note: 'Wins on short direct answers.' },
      { label: 'EAT', sub: 'cache fork', val: 0.6750, kind: 'blue', badge: 'fork', note: 'Strong on short direct CoT.' },
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.6127, kind: 'hero', badge: 'beats fixed & DEER', note: 'Beats Fixed Budget and DEER, trails EAT and Dynasor here.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.6049, kind: 'warn', badge: 'single pass', note: 'Per-token entropy.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.5982, kind: 'bar', badge: 'baseline', note: 'Uniform cap.' },
      { label: 'DEER', sub: 'cache fork', val: 0.5874, kind: 'green', badge: 'fork', note: 'Trial-answer confidence.' },
    ],
  },
  {
    id: 'q3_math',
    label: 'Qwen3-4B MATH-500',
    title: 'Short direct math: Qwen3-4B-Instruct (MATH-500)',
    sub: 'Short direct math answers on MATH-500',
    pill: 'higher = better',
    min: 0.35,
    max: 0.47,
    ref: 0.3958,
    refLabel: 'fixed 0.396',
    fmt: (v) => v.toFixed(4),
    rows: [
      { label: 'Dynasor', sub: 'cache fork', val: 0.4561, kind: 'amber', badge: '#1 here', note: 'Step KL.' },
      { label: 'EAT', sub: 'cache fork', val: 0.4448, kind: 'blue', badge: 'fork', note: 'Answer entropy.' },
      { label: 'KL-VOI probe', sub: 'hidden state', val: 0.4145, kind: 'hero', badge: 'beats fixed & DEER', note: 'Beats Fixed Budget, Token Entropy, and DEER.' },
      { label: 'Token entropy', sub: 'single pass', val: 0.4107, kind: 'warn', badge: 'single pass', note: 'Per-token entropy.' },
      { label: 'Fixed budget', sub: 'uniform', val: 0.3958, kind: 'bar', badge: 'baseline', note: 'Uniform cap.' },
      { label: 'DEER', sub: 'cache fork', val: 0.3624, kind: 'green', badge: 'fork', note: 'Trial-answer confidence.' },
    ],
  },
];

function renderV4(fig: HTMLElement, tips: Tips) {
  let tabId = 'huginn';

  const card = fragment(`
    <div class="vc-card">
      <div class="vc-head">
        <div>
          <div class="vc-title"></div>
          <div class="vc-sub"></div>
        </div>
        <span class="vc-pill vc-dir-pill"></span>
      </div>
      <div class="vc-tabs" role="tablist">
        ${V4_TABS.map((t, i) => `<button type="button" class="vc-tab${i === 0 ? ' is-selected' : ''}" data-tab="${t.id}">${esc(t.label)}</button>`).join('')}
      </div>
      <div class="vc-axis"><span></span><span class="vc-axis-plot"></span><span></span></div>
      <div class="vc-rows"></div>
    </div>
  `);
  fig.append(card);

  const titleEl = card.querySelector('.vc-title') as HTMLElement;
  const subEl = card.querySelector('.vc-sub') as HTMLElement;
  const pillEl = card.querySelector('.vc-dir-pill') as HTMLElement;
  const axisPlot = card.querySelector('.vc-axis-plot') as HTMLElement;
  const rowsEl = card.querySelector('.vc-rows') as HTMLElement;

  const draw = () => {
    tips.hide();
    const tab = V4_TABS.find((t) => t.id === tabId)!;
    titleEl.textContent = tab.title;
    subEl.textContent = tab.sub;
    pillEl.textContent = tab.pill;

    const pct = (v: number) => clamp(((v - tab.min) / (tab.max - tab.min)) * 100, 3, 100).toFixed(2);
    const refPct = pct(tab.ref);

    axisPlot.innerHTML = `<span class="vc-ref" style="left:${refPct}%">${esc(tab.refLabel)}</span>`;
    rowsEl.innerHTML =
      `<div class="vc-overlay"><i style="left:${refPct}%"></i></div>` +
      tab.rows
        .map(
          (r, i) => `
          <button type="button" class="vc-row vc-k-${r.kind}${r.kind === 'hero' ? ' is-hero' : ''}" data-i="${i}">
            <span class="vc-label">${esc(r.label)}${r.sub ? `<span class="vc-sublabel">${esc(r.sub)}</span>` : ''}</span>
            <span class="vc-track"><span class="vc-bar" style="width:${pct(r.val)}%"></span></span>
            <span class="vc-val">${tab.fmt(r.val)}</span>
          </button>`,
        )
        .join('');

    rowsEl.querySelectorAll<HTMLElement>('.vc-row').forEach((el) => {
      const r = tab.rows[Number(el.dataset.i)];
      tips.bind(el, {
        title: r.label,
        badge: r.badge,
        kv: [[tab.id === 'huginn' ? 'FineWeb loss' : 'AUC', tab.fmt(r.val)]],
        note: r.note,
      });
    });
  };

  card.querySelectorAll<HTMLButtonElement>('.vc-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabId = btn.dataset.tab!;
      card.querySelectorAll('.vc-tab').forEach((b) => b.classList.toggle('is-selected', b === btn));
      draw();
    });
  });

  draw();
}

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------

export function mountVoiCharts() {
  document.querySelectorAll<HTMLElement>('figure.voi-chart').forEach((fig, idx) => {
    if (fig.dataset.ready) return;
    const which = fig.dataset.chart;
    const tips = new Tips(fig, `vc-tip-${which ?? idx}`);
    if (which === 'v1') renderV1(fig, tips);
    else if (which === 'v2') renderV2(fig, tips);
    else if (which === 'v3') renderV3(fig, tips);
    else if (which === 'v4') renderV4(fig, tips);
    fig.dataset.ready = '1';
  });
}
