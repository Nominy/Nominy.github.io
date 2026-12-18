// Clean, minimal interactive charts for the ReLU^2 + Diag+Wood32 post.
// Three focused charts: b1 (CounterFact), b2 (Self-gen & 200 docs), b3 (33M ReLU^2 vs SwiGLU).

type KV = [string, string];
interface Tip {
  title: string;
  kv?: KV[];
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
    this.tip.className = 'bc-tip';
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
    owner.closest('.bc-rows')?.classList.add('has-active');

    const kv = content.kv?.length
      ? `<dl>${content.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
      : '';
    this.tip.innerHTML = `<div class="bc-tip-title">${esc(content.title)}</div>${kv}`;
    this.place(anchor);
    this.tip.classList.add('is-shown');
  }

  hide() {
    if (!this.owner) return;
    this.owner.classList.remove('is-active');
    this.owner.closest('.bc-rows')?.classList.remove('has-active');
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
    let top = above >= pad && a.top - th - gap >= 0 ? above : below;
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
    el.addEventListener('click', (e) => {
      if (this.pointerType === 'mouse') return;
      e.stopPropagation();
      if (this.isOwner(el)) this.hide();
      else this.show(content, anchor(), el);
    });
  }
}

interface BarItem {
  label: string;
  val: number;
  valText: string;
  kind?: 'hero' | 'green' | 'blue' | 'warn' | 'muted';
  tip: Tip;
}

function renderBars(
  host: HTMLElement,
  tips: Tips,
  items: BarItem[],
  opts: { min?: number; max: number; ref?: { val: number; label: string }; reserveAxis?: boolean },
) {
  host.innerHTML = '';
  const min = opts.min ?? 0;
  const span = opts.max - min || 1;
  const pct = (v: number) => clamp(((v - min) / span) * 100, 0, 100);

  if (opts.ref) {
    const p = pct(opts.ref.val);
    host.append(
      fragment(
        `<div class="bc-axis"><span></span><div class="bc-axis-plot"><span class="bc-ref" style="left:${p.toFixed(1)}%">${esc(opts.ref.label)}</span></div><span></span></div>`,
      ),
    );
  } else if (opts.reserveAxis) {
    host.append(fragment(`<div class="bc-axis" aria-hidden="true"></div>`));
  }

  const rows = fragment(`<div class="bc-rows"></div>`);
  if (opts.ref) {
    const p = pct(opts.ref.val);
    rows.append(fragment(`<div class="bc-overlay"><i style="left:${p.toFixed(1)}%"></i></div>`));
  }

  for (const it of items) {
    const kCls = it.kind && it.kind !== 'muted' ? `bc-k-${it.kind}` : '';
    const heroCls = it.kind === 'hero' ? 'is-hero' : '';
    const w = Math.max(1.2, pct(it.val));
    const row = fragment(
      `<button type="button" class="bc-row ${kCls} ${heroCls}">` +
        `<span class="bc-label">${esc(it.label)}</span>` +
        `<div class="bc-track"><span class="bc-bar" style="width:${w.toFixed(1)}%"></span></div>` +
        `<span class="bc-val">${esc(it.valText)}</span>` +
      `</button>`,
    );
    tips.bind(row, it.tip);
    rows.append(row);
  }
  host.append(rows);
}

interface CurveSeries {
  name: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

function renderCurve(
  host: HTMLElement,
  tips: Tips,
  opts: {
    xLabels: string[];
    series: CurveSeries[];
    yMin: number;
    yMax: number;
    yTicks: number[];
    yFmt: (v: number) => string;
    tipTitle: (idx: number) => string;
  },
) {
  host.innerHTML = '';
  host.append(
    fragment(
      `<div class="bc-legend">${opts.series
        .map((s) => `<span class="bc-key"><i class="bc-key-dot" style="background:${s.color}"></i>${esc(s.name)}</span>`)
        .join('')}</div>`,
    ),
  );

  const W = 560;
  const H = 210;
  const padL = 44;
  const padR = 16;
  const padT = 12;
  const padB = 26;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const n = opts.xLabels.length;
  const xAt = (i: number) => padL + (n > 1 ? (i / (n - 1)) * pw : pw / 2);
  const yAt = (v: number) => padT + (1 - (v - opts.yMin) / (opts.yMax - opts.yMin)) * ph;

  const gridSvg = opts.yTicks
    .map((t) => {
      const y = yAt(t);
      return (
        `<line class="bc-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"/>` +
        `<text class="bc-tick" x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${esc(opts.yFmt(t))}</text>`
      );
    })
    .join('');

  const xTickSvg = opts.xLabels
    .map((lb, i) => `<text class="bc-tick" x="${xAt(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(lb)}</text>`)
    .join('');

  const linesSvg = opts.series
    .map((s) => {
      const d = s.values.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
      const pts = s.values
        .map((v, i) => `<circle class="bc-pt" cx="${xAt(i).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="4" fill="${s.color}"/>`)
        .join('');
      return `<path class="bc-line ${s.dashed ? 'bc-line--dashed' : ''}" d="${d}" stroke="${s.color}"/>${pts}`;
    })
    .join('');

  const wrap = fragment(
    `<div class="bc-curve"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">` +
      gridSvg +
      xTickSvg +
      `<line class="bc-guide" x1="0" y1="${padT}" x2="0" y2="${H - padB}"/>` +
      linesSvg +
      `</svg></div>`,
  );
  const svg = wrap.querySelector('svg')!;
  const guide = svg.querySelector('.bc-guide')!;

  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const rel = clamp((e.clientX - r.left) / r.width, 0, 1) * W;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(xAt(i) - rel);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const gx = xAt(best);
    guide.setAttribute('x1', gx.toFixed(1));
    guide.setAttribute('x2', gx.toFixed(1));
    svg.classList.add('is-active');
    tips.show(
      { title: opts.tipTitle(best), kv: opts.series.map((s) => [s.name, opts.yFmt(s.values[best])]) },
      { x: e.clientX, top: r.top + 16, bottom: r.bottom - 16 },
      svg,
    );
  });
  svg.addEventListener('pointerleave', () => {
    svg.classList.remove('is-active');
    tips.hide();
  });

  host.append(wrap);
}

// =========================================================================
// B1: CounterFact 100 edits — Instant 2-column story (Recall vs Reasoning)
// =========================================================================
function mountB1(fig: HTMLElement) {
  const tips = new Tips(fig, 'bc-tip-b1');
  const card = fragment(
    `<div class="bc-card">` +
      `<div class="bc-title">CounterFact: 100 edits in a row (Nemotron-4B)</div>` +
      `<div class="bc-tabs" role="tablist"></div>` +
      `<div class="bc-body"></div>` +
    `</div>`,
  );
  fig.replaceChildren(card, tips.tip);

  const tabsEl = card.querySelector('.bc-tabs') as HTMLElement;
  const bodyEl = card.querySelector('.bc-body') as HTMLElement;

  const drawMain = () => {
    bodyEl.innerHTML = '';
    const split = fragment(
      `<div class="bc-split">` +
        `<div class="bc-col"><div class="bc-split-title">Recall on 100 edits</div><div class="bc-left"></div></div>` +
        `<div class="bc-col"><div class="bc-split-title">ARC-C reasoning</div><div class="bc-right"></div></div>` +
      `</div>`,
    );
    bodyEl.append(split);

    renderBars(
      split.querySelector('.bc-left') as HTMLElement,
      tips,
      [
        {
          label: 'Diag+Wood32',
          val: 94,
          valText: '94%',
          kind: 'hero',
          tip: {
            title: 'Diag+Wood32 (Nemotron-4B)',
            kv: [['Edit recall', '94%'], ['Unseen paraphrase', '61%'], ['ARC-C', '47.5% (no drop)'], ['FineWeb drift', '+0.01']],
          },
        },
        {
          label: 'SGD',
          val: 54,
          valText: '54%',
          kind: 'warn',
          tip: {
            title: 'SGD (Nemotron-4B)',
            kv: [['Edit recall', '54%'], ['Unseen paraphrase', '55%'], ['ARC-C', '40.0% (-7.5%)'], ['FineWeb drift', '+1.56']],
          },
        },
        {
          label: 'Online-LoRA',
          val: 50,
          valText: '50%',
          kind: 'blue',
          tip: {
            title: 'Online-LoRA (Nemotron-4B)',
            kv: [['Edit recall', '50%'], ['Unseen paraphrase', '44%'], ['ARC-C', '32.5% (-15%)'], ['FineWeb drift', '+0.87']],
          },
        },
      ],
      { max: 100, reserveAxis: true },
    );

    renderBars(
      split.querySelector('.bc-right') as HTMLElement,
      tips,
      [
        {
          label: 'Diag+Wood32',
          val: 47.5,
          valText: '47.5%',
          kind: 'hero',
          tip: { title: 'Diag+Wood32', kv: [['ARC-C', '47.5%'], ['Base model', '47.5%'], ['World40', '97.5%']] },
        },
        {
          label: 'SGD',
          val: 40.0,
          valText: '40.0%',
          kind: 'warn',
          tip: { title: 'SGD', kv: [['ARC-C', '40.0%'], ['Change', '-7.5%']] },
        },
        {
          label: 'Online-LoRA',
          val: 32.5,
          valText: '32.5%',
          kind: 'blue',
          tip: { title: 'Online-LoRA', kv: [['ARC-C', '32.5%'], ['Change', '-15.0%']] },
        },
      ],
      { max: 56, ref: { val: 47.5, label: 'Base 47.5%' } },
    );
  };

  const tabs = [
    { label: 'Recall & ARC-C', draw: drawMain },
    {
      label: 'FineWeb drift',
      draw: () =>
        renderBars(
          bodyEl,
          tips,
          [
            {
              label: 'Diag+Wood32',
              val: 0.01,
              valText: '+0.01',
              kind: 'hero',
              tip: { title: 'Diag+Wood32', kv: [['FineWeb drift', '+0.0101'], ['155x lower than SGD', '']] },
            },
            {
              label: 'Online-LoRA',
              val: 0.87,
              valText: '+0.87',
              kind: 'blue',
              tip: { title: 'Online-LoRA', kv: [['FineWeb drift', '+0.87'], ['Perplexity', '22.5 -> 53.4']] },
            },
            {
              label: 'SGD',
              val: 1.56,
              valText: '+1.56',
              kind: 'warn',
              tip: { title: 'SGD', kv: [['FineWeb drift', '+1.56'], ['Perplexity', '22.5 -> 107.3']] },
            },
          ],
          { max: 1.7 },
        ),
    },
    {
      label: 'ReLU^2 vs SwiGLU',
      draw: () =>
        renderBars(
          bodyEl,
          tips,
          [
            {
              label: 'Nemotron-4B (ReLU^2)',
              val: 44,
              valText: '44%',
              kind: 'hero',
              tip: { title: 'Nemotron-4B (matched 1x step)', kv: [['Recall', '44%'], ['Paraphrase', '27%'], ['Drift', '-0.001']] },
            },
            {
              label: 'Qwen3.5-4B (SwiGLU)',
              val: 11,
              valText: '11%',
              kind: 'blue',
              tip: { title: 'Qwen3.5-4B (matched 1x step)', kv: [['Recall', '11% (4x lower)'], ['Paraphrase', '9.5%'], ['Drift', '+0.001']] },
            },
          ],
          { max: 55 },
        ),
    },
  ];

  tabs.forEach((t, idx) => {
    const btn = fragment(`<button type="button" class="bc-tab${idx === 0 ? ' is-selected' : ''}">${esc(t.label)}</button>`);
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('.bc-tab').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      tips.hide();
      t.draw();
    });
    tabsEl.append(btn);
  });
  tabs[0].draw();
}

// =========================================================================
// B2: 30 self-generated turns & 200 FineWeb docs
// =========================================================================
function mountB2(fig: HTMLElement) {
  const tips = new Tips(fig, 'bc-tip-b2');
  const card = fragment(
    `<div class="bc-card">` +
      `<div class="bc-title">Training on its own outputs (30 turns, Nemotron-4B)</div>` +
      `<div class="bc-tabs" role="tablist"></div>` +
      `<div class="bc-body"></div>` +
    `</div>`,
  );
  fig.replaceChildren(card, tips.tip);

  const tabsEl = card.querySelector('.bc-tabs') as HTMLElement;
  const bodyEl = card.querySelector('.bc-body') as HTMLElement;
  const titleEl = card.querySelector('.bc-title') as HTMLElement;

  const tabs = [
    {
      label: '30 self-gen turns',
      title: 'Training on its own outputs (30 turns, Nemotron-4B)',
      draw: () =>
        renderCurve(bodyEl, tips, {
          xLabels: ['Turn 0', 'Turn 5', 'Turn 10', 'Turn 20', 'Turn 30'],
          series: [
            { name: 'Diag+Wood32', color: 'var(--accent)', values: [0, -0.003, -0.003, 0.001, 0.0] },
            { name: 'SGD', color: 'var(--bc-warn)', dashed: true, values: [0, 0.144, 0.200, 0.344, 0.474] },
            { name: 'Online-LoRA', color: 'var(--bc-blue)', dashed: true, values: [0, 0.159, 0.378, 0.569, 0.730] },
          ],
          yMin: -0.05,
          yMax: 0.80,
          yTicks: [0, 0.2, 0.4, 0.6, 0.8],
          yFmt: (v) => (v <= 0.005 ? '0.00' : `+${v.toFixed(2)}`),
          tipTitle: (i) => `${['Turn 0', 'Turn 5', 'Turn 10', 'Turn 20', 'Turn 30'][i]} (FineWeb drift)`,
        }),
    },
    {
      label: '200 FineWeb docs',
      title: 'After 200 FineWeb docs (zero replay)',
      draw: () => {
        bodyEl.innerHTML = '';
        const split = fragment(
          `<div class="bc-split">` +
            `<div class="bc-col"><div class="bc-split-title">First 10 docs kept (Nemotron)</div><div class="bc-left"></div></div>` +
            `<div class="bc-col"><div class="bc-split-title">New-text gain (200 docs)</div><div class="bc-right"></div></div>` +
          `</div>`,
        );
        bodyEl.append(split);
        renderBars(
          split.querySelector('.bc-left') as HTMLElement,
          tips,
          [
            { label: 'Diag+Wood32', val: 115, valText: '115%', kind: 'hero', tip: { title: 'Diag+Wood32 (Nemotron-4B)', kv: [['First 10 docs kept', '115%'], ['New-text gain', '+0.110'], ['ARC-C', '50.0% (+2.5%)']] } },
            { label: 'Online-LoRA', val: 110, valText: '110%', kind: 'blue', tip: { title: 'Online-LoRA (Nemotron-4B)', kv: [['First 10 docs kept', '110%'], ['New-text gain', '+0.064'], ['ARC-C', '45.0% (-2.5%)']] } },
            { label: 'SGD', val: 54, valText: '54%', kind: 'warn', tip: { title: 'SGD (Nemotron-4B)', kv: [['First 10 docs kept', '54%'], ['New-text gain', '+0.093'], ['ARC-C', '47.5%']] } },
          ],
          { max: 130 },
        );
        renderBars(
          split.querySelector('.bc-right') as HTMLElement,
          tips,
          [
            { label: 'ReLU^2 + DW32', val: 0.110, valText: '+0.110', kind: 'hero', tip: { title: 'Nemotron-4B + Diag+Wood32', kv: [['Unseen 2nd-half gain', '+0.110'], ['ARC-C', '50.0% (+2.5%)']] } },
            { label: 'ReLU^2 + LoRA', val: 0.064, valText: '+0.064', kind: 'blue', tip: { title: 'Nemotron-4B + Online-LoRA', kv: [['Unseen 2nd-half gain', '+0.064'], ['ARC-C', '45.0% (-2.5%)']] } },
            { label: 'SwiGLU + DW32', val: 0.040, valText: '+0.040', kind: 'green', tip: { title: 'Qwen3.5-4B + Diag+Wood32', kv: [['Unseen 2nd-half gain', '+0.040'], ['First 10 docs kept', '100%']] } },
          ],
          { max: 0.13 },
        );
      },
    },
  ];

  tabs.forEach((t, idx) => {
    const btn = fragment(`<button type="button" class="bc-tab${idx === 0 ? ' is-selected' : ''}">${esc(t.label)}</button>`);
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('.bc-tab').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      titleEl.textContent = t.title;
      tips.hide();
      t.draw();
    });
    tabsEl.append(btn);
  });
  tabs[0].draw();
}

// =========================================================================
// B3: Small 33M scratch test — ReLU^2 vs SwiGLU
// =========================================================================
function mountB3(fig: HTMLElement) {
  const tips = new Tips(fig, 'bc-tip-b3');
  const card = fragment(
    `<div class="bc-card">` +
      `<div class="bc-title">33M from scratch: ReLU^2 vs SwiGLU (same data & size)</div>` +
      `<div class="bc-body"></div>` +
    `</div>`,
  );
  fig.replaceChildren(card, tips.tip);
  const bodyEl = card.querySelector('.bc-body') as HTMLElement;

  const split = fragment(
    `<div class="bc-split">` +
      `<div class="bc-col"><div class="bc-split-title">Active neurons per token</div><div class="bc-left"></div></div>` +
      `<div class="bc-col"><div class="bc-split-title">Pretrain loss (lower better)</div><div class="bc-right"></div></div>` +
    `</div>`,
  );
  bodyEl.append(split);

  renderBars(
    split.querySelector('.bc-left') as HTMLElement,
    tips,
    [
      {
        label: 'ReLU^2 (4B)',
        val: 9.3,
        valText: '9%',
        kind: 'hero',
        tip: { title: 'Nemotron-4B (ReLU^2)', kv: [['Active per token', '9.3%'], ['Quiet (zero)', '90.7%']] },
      },
      {
        label: 'ReLU^2 (33M)',
        val: 25,
        valText: '25%',
        kind: 'green',
        tip: { title: '33M ReLU^2', kv: [['Active per token', '~25%'], ['Dead neurons', '0%']] },
      },
      {
        label: 'SwiGLU',
        val: 100,
        valText: '100%',
        kind: 'blue',
        tip: { title: 'SwiGLU (33M & 4B)', kv: [['Active per token', '100%'], ['Exact zeros', '0%']] },
      },
    ],
    { max: 105 },
  );

  renderBars(
    split.querySelector('.bc-right') as HTMLElement,
    tips,
    [
      {
        label: 'ReLU^2',
        val: 4.171,
        valText: '4.171',
        kind: 'hero',
        tip: { title: 'ReLU^2 (3 seeds)', kv: [['Val loss', '4.1705'], ['Dead neurons', '0%']] },
      },
      {
        label: 'SwiGLU',
        val: 4.187,
        valText: '4.187',
        kind: 'blue',
        tip: { title: 'SwiGLU (3 seeds)', kv: [['Val loss', '4.1867'], ['Dead neurons', '0%']] },
      },
      {
        label: 'Hard Top-k',
        val: 4.213,
        valText: '4.213',
        kind: 'warn',
        tip: { title: 'Forced Top-k', kv: [['Val loss', '4.2133'], ['Dead neurons', '13%']] },
      },
    ],
    { min: 4.15, max: 4.225 },
  );
}

export function mountBeliefCharts() {
  document.querySelectorAll<HTMLElement>('figure.belief-chart').forEach((fig) => {
    if (fig.dataset.ready) return;
    const id = fig.dataset.chart;
    if (id === 'b1') mountB1(fig);
    else if (id === 'b2') mountB2(fig);
    else if (id === 'b3') mountB3(fig);
    fig.dataset.ready = '1';
  });
}
