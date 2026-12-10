// Interactive charts for the Theta-200M post. Markdown places
// <figure class="theta-chart" data-chart="c1|c2|c3"> placeholders; mountThetaCharts()
// renders them. Every number comes from run29/build_nafty_theta_post.py and the
// result JSON it reads (also listed in the post's appendix).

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
const signed = (v: number, digits: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(digits)}`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function fragment(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

// ---------------------------------------------------------------------------
// Tooltip controller: one tooltip per figure, kept inside the figure's box.
// Mouse: hover. Keyboard: focus. Touch/pen: tap to toggle, tap elsewhere to close.
// ---------------------------------------------------------------------------

class Tips {
  readonly tip: HTMLDivElement;
  private owner: Element | null = null;
  private onHide: (() => void) | null = null;
  private pointerType = 'mouse';

  constructor(private readonly fig: HTMLElement, id: string) {
    this.tip = document.createElement('div');
    this.tip.className = 'tc-tip';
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

  show(content: Tip, anchor: Anchor, owner: Element, onHide?: () => void) {
    if (this.owner !== owner) this.hide();
    this.owner = owner;
    this.onHide = onHide ?? null;
    owner.classList.add('is-active');
    owner.closest('.tc-rows')?.classList.add('has-active');
    owner.setAttribute('aria-describedby', this.tip.id);

    const kv = content.kv?.length
      ? `<dl>${content.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
      : '';
    this.tip.innerHTML =
      `<div class="tc-tip-title">${esc(content.title)}` +
      (content.badge ? ` <span class="tc-tip-badge">${esc(content.badge)}</span>` : '') +
      `</div>${kv}` +
      (content.note ? `<p class="tc-tip-note">${esc(content.note)}</p>` : '');
    this.place(anchor);
    this.tip.classList.add('is-shown');
  }

  hide() {
    if (!this.owner) return;
    this.owner.classList.remove('is-active');
    this.owner.closest('.tc-rows')?.classList.remove('has-active');
    this.owner.removeAttribute('aria-describedby');
    this.owner = null;
    this.tip.classList.remove('is-shown');
    const cb = this.onHide;
    this.onHide = null;
    cb?.();
  }

  private place(a: Anchor) {
    const fr = this.fig.getBoundingClientRect();
    const tw = this.tip.offsetWidth;
    const th = this.tip.offsetHeight;
    const pad = 8;
    const gap = 10;
    const left = clamp(a.x - fr.left - tw / 2, pad, fr.width - tw - pad);
    const above = a.top - fr.top - th - gap;
    const below = a.bottom - fr.top + gap;
    // Prefer above; drop below when above would leave the figure or the viewport.
    const aboveFits = above >= pad && a.top - th - gap >= 0;
    const belowFits = below + th <= fr.height - pad;
    let top = aboveFits || !belowFits ? above : below;
    top = clamp(top, pad, Math.max(pad, fr.height - th - pad));
    this.tip.style.left = `${Math.round(left)}px`;
    this.tip.style.top = `${Math.round(top)}px`;
  }

  /** Bind a button: tooltip anchored to the pointer (mouse) or to `mark` (focus/tap). */
  bind(el: HTMLElement, content: Tip, mark: Element = el) {
    const anchor = (clientX?: number): Anchor => {
      const r = el.getBoundingClientRect();
      const m = mark.getBoundingClientRect();
      return { x: clientX ?? m.left + m.width / 2, top: r.top, bottom: r.bottom };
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
// Chart 1: GPT-2 124M weight compression vs. language loss
// ---------------------------------------------------------------------------

type C1Kind = 'ref' | 'linear' | 'theta' | 'warn';
interface C1Row {
  label: string;
  kind: C1Kind;
  loss: number;
  badge: string;
  extra?: KV[];
  note: string;
}

const ORIG_LOSS = 3.51;
const UNIGRAM = 7.5783;
const UNIFORM = 10.8249;

const C1_ROWS: C1Row[] = [
  {
    label: 'Original GPT-2',
    kind: 'ref',
    loss: 3.51,
    badge: 'uncompressed',
    extra: [['Perplexity', '33.45']],
    note: 'Stock openai-community/gpt2 (12L × 768) on 32,768 FineWeb-10B validation tokens.',
  },
  {
    label: 'INT8 quantization',
    kind: 'ref',
    loss: 3.6914,
    badge: 'reference',
    note: "Per-tensor symmetric INT8, 2× payload compression. Payload only: excludes Theta's decoder and LAPE store.",
  },
  {
    label: 'Shrunk PCA (0.25×)',
    kind: 'linear',
    loss: 8.6263,
    badge: 'linear 256→128',
    extra: [['Effective rms_r', '0.204']],
    note: 'Per-tensor PCA with 2D weights damped 4×: the best point of the s = 1.00…0.05 sweep, chosen on this val split (s = 0.35: 8.97, s = 0.15: 8.76). 1D norms and biases exact.',
  },
  {
    label: 'Theta-200M (1D exact)',
    kind: 'theta',
    loss: 8.8098,
    badge: '256→128',
    extra: [
      ['rms_r', '0.769'],
      ['All-2D rel. L2', '0.630'],
    ],
    note: "1D norms and biases kept exact. 12.0 nats below RMS-matched PCA without heavy damping, but above the held-out unigram. Held-out status of stock GPT-2 in Theta's 50k-model pool is unknown.",
  },
  {
    label: 'Random ortho (0.85×)',
    kind: 'linear',
    loss: 14.0603,
    badge: 'linear 256→128',
    extra: [['Effective rms_r', '0.601']],
    note: 'One random orthogonal draw; s = 0.85 is the lowest point of the s = 1.00…0.45 grid. 1D exact.',
  },
  {
    label: 'Theta-200M (raw decode)',
    kind: 'warn',
    loss: 18.3746,
    badge: 'end to end',
    note: 'Every weight decoded, 1D included. Averaging the two separately encoded copies of the tied wte / lm_head gives 14.78 (single-copy dedup: 16.58).',
  },
  {
    label: 'PCA (RMS-matched)',
    kind: 'linear',
    loss: 20.8219,
    badge: 'linear 256→128',
    note: "Per-tensor PCA rescaled to Theta's per-tensor RMS, 1D exact. Unshrunk PCA (s = 1.00) scores 22.39 with lower all-2D rel. L2 than Theta (0.571 vs 0.630).",
  },
];

function c1Tip(r: C1Row): Tip {
  const kv: KV[] = [['Val loss', `${r.loss.toFixed(4)} nats`]];
  if (r.loss !== ORIG_LOSS) kv.push(['Δ vs original', signed(r.loss - ORIG_LOSS, 4)]);
  kv.push(['Δ vs held-out unigram', signed(r.loss - UNIGRAM, 4)]);
  return { title: r.label, badge: r.badge, kv: [...kv, ...(r.extra ?? [])], note: r.note };
}

function renderC1(fig: HTMLElement, tips: Tips) {
  const vmax = 23;
  const pos = (v: number) => clamp((v / vmax) * 100, 0, 100).toFixed(2);
  const rows = C1_ROWS.map(
    (r, i) => `
      <button type="button" class="tc-row tc-k-${r.kind}${r.kind === 'theta' ? ' is-hero' : ''}" data-i="${i}">
        <span class="tc-label">${esc(r.label)}</span>
        <span class="tc-track"><span class="tc-bar tc-mark" style="width:${pos(r.loss)}%"></span></span>
        <span class="tc-val">${r.loss.toFixed(2)}</span>
      </button>`,
  ).join('');

  const card = fragment(`
    <div class="tc-card tc-card--c1">
      <div class="tc-head">
        <div>
          <div class="tc-title" id="tc-c1-title">GPT-2 124M: weight compression vs. language loss</div>
          <div class="tc-sub">FineWeb-10B validation loss in nats · dashed lines are held-out unigram and uniform guessing</div>
        </div>
        <span class="tc-pill">lower = better</span>
      </div>
      <div class="tc-legend">
        <span class="tc-key"><i style="background:var(--accent)"></i>Theta-200M (1D exact)</span>
        <span class="tc-key"><i style="background:var(--tc-bar)"></i>Linear 256→128 baselines (1D exact)</span>
        <span class="tc-key"><i style="background:var(--tc-green)"></i>Original / INT8</span>
      </div>
      <div class="tc-axis">
        <span></span>
        <span class="tc-axis-plot">
          <button type="button" class="tc-ref tc-ref--before" style="left:${pos(UNIGRAM)}%">unigram 7.58</button>
          <button type="button" class="tc-ref tc-ref--after" style="left:${pos(UNIFORM)}%">uniform 10.82</button>
        </span>
        <span></span>
      </div>
      <div class="tc-rows">
        ${rows}
        <div class="tc-overlay" aria-hidden="true">
          <i style="left:${pos(UNIGRAM)}%"></i><i style="left:${pos(UNIFORM)}%"></i>
        </div>
      </div>
      <div class="tc-foot">Hover or tap a row for exact losses and caveats</div>
    </div>`);
  fig.prepend(card);

  card.querySelectorAll<HTMLElement>('.tc-row').forEach((row) => {
    const r = C1_ROWS[Number(row.dataset.i)];
    tips.bind(row, c1Tip(r), row.querySelector('.tc-bar')!);
  });
  const [uni, unif] = card.querySelectorAll<HTMLElement>('.tc-ref');
  tips.bind(uni, {
    title: 'Held-out unigram',
    badge: 'baseline',
    kv: [['Val loss', `${UNIGRAM.toFixed(4)} nats`]],
    note: 'Fit on the 50M FineWeb tokens before the validation offset (zero overlap) with Laplace smoothing; α ∈ {1.0, 0.1, 0.01} all give 7.5783.',
  });
  tips.bind(unif, {
    title: 'Uniform guessing',
    badge: 'baseline',
    kv: [['Val loss', `${UNIFORM.toFixed(4)} nats`]],
    note: 'ln(50257): every GPT-2 token equally likely.',
  });
}

// ---------------------------------------------------------------------------
// Chart 2: 1D sensitivity in GPT-2 (residual RMS ratios) + window refinement drift
// ---------------------------------------------------------------------------

// Decoded / original residual RMS per layer (L0..L12), 4,096 tokens.
const C2_FULL = [0.82, 0.73, 2.31, 6.14, 5.5, 5.17, 5.17, 4.81, 4.48, 4.16, 3.7, 2.87, 0.43];
const C2_1D = [1.0, 1.34, 1.96, 5.29, 4.84, 4.17, 4.42, 3.95, 3.63, 3.24, 2.8, 2.16, 1.12];
const C2_LNW = [1.0, 1.15, 1.26, 2.37, 2.28, 2.02, 2.63, 2.31, 2.08, 1.83, 1.6, 1.27, 1.07];
const C2_ORIG_RMS = [0.17, 1.85, 2.29, 4.66, 5.01, 5.31, 5.56, 5.81, 6.14, 6.6, 7.41, 9.39, 9.52];

const C2_SERIES_TIPS: Record<'d1' | 'full' | 'lnw', Tip> = {
  d1: {
    title: '1D-only knock-in',
    badge: 'all 2D exact',
    kv: [
      ['Decoded params', '121,344 (0.098% tied)'],
      ['Peak ratio', '5.29× at L3'],
      ['Val loss', '13.7186 (+10.21)'],
    ],
    note: 'Original GPT-2 with only its norms and biases replaced by Theta-decoded values.',
  },
  full: {
    title: 'Full raw decode',
    kv: [
      ['Peak ratio', '6.14× at L3'],
      ['Val loss', '18.3746 (+14.86)'],
    ],
    note: 'Every weight decoded end to end.',
  },
  lnw: {
    title: 'LN-weight-only knock-in',
    kv: [
      ['Decoded params', '19,200 (0.015% tied)'],
      ['Peak ratio', '2.63× at L6'],
      ['Val loss', '15.6131 (+12.10)'],
    ],
    note: "Only LayerNorm weights decoded. GPT-2's ln_f.weight spans 0.004–17.42 (4,355×).",
  },
};

interface DriftRow {
  label: string;
  pct: number;
  tip: Tip;
}

const C2_DRIFT: DriftRow[] = [
  {
    label: 'ViT-S seeds 3–5 · norm.w',
    pct: 84.8,
    tip: {
      title: 'ViT-S norm.w, seeds 3–5',
      badge: 'untouched seeds',
      kv: [
        ['Seed 3', '+90.1%'],
        ['Seed 4', '+85.4%'],
        ['Seed 5', '+78.9%'],
        ['Mean rel. L2', '0.0257 → 0.0475'],
      ],
      note: 'Weight-space drift only. Restoring 0-step norm.w after refinement did not improve accuracy on seeds 0, 3, 4 or 5.',
    },
  },
  {
    label: 'ViT-S seeds 0–2 · norm.w',
    pct: 77.1,
    tip: {
      title: 'ViT-S norm.w, seeds 0–2',
      kv: [
        ['Seed 0', '+78.1% (0.0265 → 0.0472)'],
        ['Seed 1', '+81.3% (0.0261 → 0.0474)'],
        ['Seed 2', '+71.8% (0.0277 → 0.0476)'],
      ],
    },
  },
  {
    label: 'LM1B seeds 0–1 · ln.w',
    pct: 32.6,
    tip: {
      title: 'LM1B GPT-2 block LayerNorm weights',
      kv: [
        ['Seed 0', '+34.1%'],
        ['Seed 1', '+31.2%'],
      ],
      note: 'Restoring 0-step norms after refinement: +0.19 nats (worse) on seed 0, −0.07 on seed 1.',
    },
  },
  {
    label: 'LM1B seeds 0–1 · ln_f.w',
    pct: 21.9,
    tip: {
      title: 'LM1B GPT-2 final LayerNorm weight',
      kv: [
        ['Seed 0', '+39.4%'],
        ['Seed 1', '+4.4%'],
      ],
    },
  },
  {
    label: 'LM1B seeds 0–1 · wte',
    pct: -55.5,
    tip: {
      title: 'LM1B GPT-2 token embedding',
      kv: [
        ['Seed 0', '−53.2%'],
        ['Seed 1', '−57.7%'],
      ],
      note: 'The large multi-window embedding matrix improves while the small 1D tensors drift.',
    },
  },
];

function renderC2(fig: HTMLElement, tips: Tips) {
  const drift = C2_DRIFT.map((r, i) => {
    const w = Math.min(50, (Math.abs(r.pct) / 95) * 50);
    const left = r.pct >= 0 ? 50 : 50 - w;
    return `
      <button type="button" class="tc-row tc-row--compact ${r.pct > 0 ? 'tc-up' : 'tc-down'}" data-i="${i}">
        <span class="tc-label">${esc(r.label)}</span>
        <span class="tc-track tc-track--center"><span class="tc-bar tc-mark" style="left:${left.toFixed(2)}%;width:${w.toFixed(2)}%"></span></span>
        <span class="tc-val">${signed(r.pct, 1)}%</span>
      </button>`;
  }).join('');

  const card = fragment(`
    <div class="tc-card tc-card--c2">
      <div class="tc-head">
        <div>
          <div class="tc-title" id="tc-c2-title">1D sensitivity in GPT-2 &amp; window refinement drift</div>
          <div class="tc-sub">Residual RMS, decoded ÷ original, per layer (top) · weight-space drift after 10 refine steps (bottom)</div>
        </div>
        <button type="button" class="tc-pill tc-pill--tip">0.098% tied 1D</button>
      </div>
      <div class="tc-legend">
        <button type="button" class="tc-key" data-s="d1"><i style="background:var(--accent)"></i>1D-only knock-in · peak 5.29×</button>
        <button type="button" class="tc-key" data-s="full"><i class="tc-key-dash"></i>Full raw decode · 6.14×</button>
        <button type="button" class="tc-key" data-s="lnw"><i style="background:var(--tc-blue)"></i>LN-weight-only · 2.63×</button>
      </div>
      <div class="tc-curve" tabindex="0" role="group"
        aria-label="Residual RMS ratio by layer for three knock-in conditions. Use left and right arrow keys to step through layers."></div>
      <div class="tc-subhead">Relative L2 weight-space change after 10 steps of refine.ipynb</div>
      <div class="tc-rows tc-rows--drift">
        ${drift}
        <div class="tc-overlay" aria-hidden="true"><i class="tc-zero" style="left:50%"></i></div>
      </div>
      <div class="tc-foot">Hover or tap the curve, legend or a row for exact values</div>
    </div>`);
  fig.prepend(card);

  card.querySelectorAll<HTMLElement>('.tc-key[data-s]').forEach((key) => {
    tips.bind(key, C2_SERIES_TIPS[key.dataset.s as 'd1' | 'full' | 'lnw'], key.querySelector('i')!);
  });
  card.querySelectorAll<HTMLElement>('.tc-rows--drift .tc-row').forEach((row) => {
    tips.bind(row, C2_DRIFT[Number(row.dataset.i)].tip, row.querySelector('.tc-bar')!);
  });
  tips.bind(card.querySelector<HTMLElement>('.tc-pill--tip')!, {
    title: '1D parameters in GPT-2 124M',
    kv: [
      ['Norms + biases', '121,344 of 124,439,808'],
      ['GPT-2 ln_f.weight', '0.004 – 17.42'],
      ['Local RMSNorm model', '0.23 – 1.86'],
    ],
    note: 'On the locally trained RMSNorm transformer, decoding every 1D tensor costs only +0.03 nats: the sensitivity is architecture dependent.',
  });

  mountCurve(card.querySelector<HTMLElement>('.tc-curve')!, tips);
}

function mountCurve(wrap: HTMLElement, tips: Tips) {
  const ymax = 6.9;
  const pl = 34;
  const pr = 12;
  const pt = 12;
  const pb = 26;
  let W = 0;
  let H = 0;
  let layer = 3;
  const sx = (l: number) => pl + (l / 12) * (W - pl - pr);
  const sy = (v: number) => pt + (H - pt - pb) * (1 - v / ymax);
  const pts = (arr: number[]) => arr.map((v, l) => `${sx(l).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');

  function draw() {
    W = Math.round(wrap.clientWidth);
    if (W === 0) return;
    const narrow = W < 480;
    H = narrow ? 190 : 214;
    const step = narrow ? 4 : 2;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">`;
    for (const v of [1, 3, 6]) {
      const y = sy(v).toFixed(1);
      s += `<line class="${v === 1 ? 'tc-one' : 'tc-grid'}" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/>`;
      s += `<text class="tc-tick" x="${pl - 8}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${v}×</text>`;
    }
    for (let l = 0; l <= 12; l += step) {
      s += `<text class="tc-tick" x="${sx(l).toFixed(1)}" y="${H - 6}" text-anchor="middle">L${l}</text>`;
    }
    const area = `${sx(0).toFixed(1)},${sy(1).toFixed(1)} ${C2_1D.map((v, l) => `${sx(l).toFixed(1)},${sy(Math.max(v, 1)).toFixed(1)}`).join(' ')} ${sx(12).toFixed(1)},${sy(1).toFixed(1)}`;
    s += `<polygon class="tc-area" points="${area}"/>`;
    s += `<line class="tc-guide" x1="0" x2="0" y1="${pt}" y2="${H - pb}"/>`;
    s += `<polyline class="tc-line tc-line--full" points="${pts(C2_FULL)}"/>`;
    s += `<polyline class="tc-line tc-line--lnw" points="${pts(C2_LNW)}"/>`;
    s += `<polyline class="tc-line tc-line--d1" points="${pts(C2_1D)}"/>`;
    C2_1D.forEach((v, l) => {
      s += `<circle class="tc-pt" cx="${sx(l).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="${l === 3 ? 4.8 : 3.2}"/>`;
    });
    s += `<circle class="tc-hl tc-hl--full" r="4"/><circle class="tc-hl tc-hl--lnw" r="4"/><circle class="tc-hl tc-hl--d1" r="5.5"/>`;
    s += `</svg>`;
    wrap.innerHTML = s;
  }

  function highlight(l: number | null) {
    const svg = wrap.querySelector('svg');
    if (!svg) return;
    svg.classList.toggle('is-active', l !== null);
    if (l === null) return;
    const x = sx(l).toFixed(1);
    const guide = svg.querySelector('.tc-guide')!;
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    for (const [cls, arr] of [
      ['full', C2_FULL],
      ['lnw', C2_LNW],
      ['d1', C2_1D],
    ] as const) {
      const c = svg.querySelector(`.tc-hl--${cls}`)!;
      c.setAttribute('cx', x);
      c.setAttribute('cy', sy(arr[l]).toFixed(1));
    }
  }

  function showLayer(l: number) {
    layer = l;
    highlight(l);
    const r = wrap.getBoundingClientRect();
    const ys = [C2_FULL[l], C2_1D[l], C2_LNW[l]].map(sy);
    tips.show(
      {
        title: `Layer L${l}`,
        badge: 'residual RMS ratio',
        kv: [
          ['1D-only knock-in', `${C2_1D[l].toFixed(2)}×`],
          ['Full raw decode', `${C2_FULL[l].toFixed(2)}×`],
          ['LN-weight-only', `${C2_LNW[l].toFixed(2)}×`],
          ['Original residual RMS', C2_ORIG_RMS[l].toFixed(2)],
        ],
        note: 'Decoded ÷ original residual-stream RMS on 4,096 tokens.',
      },
      { x: r.left + sx(l), top: r.top + Math.min(...ys) - 4, bottom: r.top + Math.max(...ys) + 4 },
      wrap,
      () => highlight(null),
    );
  }

  const layerAt = (clientX: number) =>
    clamp(Math.round(((clientX - wrap.getBoundingClientRect().left - pl) / (W - pl - pr)) * 12), 0, 12);

  wrap.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') showLayer(layerAt(e.clientX));
  });
  wrap.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && tips.isOwner(wrap)) tips.hide();
  });
  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') showLayer(layerAt(e.clientX));
  });
  wrap.addEventListener('focus', () => {
    if (wrap.matches(':focus-visible')) showLayer(layer);
  });
  wrap.addEventListener('blur', () => {
    if (tips.isOwner(wrap)) tips.hide();
  });
  wrap.addEventListener('keydown', (e) => {
    const next =
      e.key === 'ArrowLeft' ? layer - 1 : e.key === 'ArrowRight' ? layer + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? 12 : null;
    if (next === null) return;
    e.preventDefault();
    showLayer(clamp(next, 0, 12));
  });

  draw();
  new ResizeObserver(() => {
    if (Math.round(wrap.clientWidth) === W) return;
    if (tips.isOwner(wrap)) tips.hide();
    draw();
  }).observe(wrap);
}

// ---------------------------------------------------------------------------
// Chart 3: ViT-S CIFAR-10 classifier-head rescaling, seed by seed
// ---------------------------------------------------------------------------

interface C3Row {
  label: string;
  tag: string;
  base: number;
  fix: number;
  hero?: boolean;
  tip: Tip;
}

const HO_ORIG = 85.58;

const C3_ROWS: C3Row[] = [
  {
    label: 'Seed 3',
    tag: 'held-out',
    base: 58.98,
    fix: 68.11,
    tip: {
      title: 'Seed 3',
      badge: 'untouched held-out',
      kv: [
        ['Original top-1', '85.29%'],
        ['0-step raw decode', '32.81%'],
        ['10-step official', '58.98%'],
        ['10-step head-only', '68.11%'],
        ['Gain', '+9.13 pp'],
        ['Head rel. L2, official', '0.892 → 0.883'],
        ['Head rel. L2, head-only', '0.276 → 0.193'],
      ],
    },
  },
  {
    label: 'Seed 4',
    tag: 'held-out',
    base: 61.0,
    fix: 66.5,
    tip: {
      title: 'Seed 4',
      badge: 'untouched held-out',
      kv: [
        ['Original top-1', '85.77%'],
        ['0-step raw decode', '35.83%'],
        ['10-step official', '61.00%'],
        ['10-step head-only', '66.50%'],
        ['Gain', '+5.50 pp'],
        ['Head rel. L2, official', '0.861 → 0.854'],
        ['Head rel. L2, head-only', '0.213 → 0.173'],
      ],
    },
  },
  {
    label: 'Seed 5',
    tag: 'held-out',
    base: 65.06,
    fix: 68.56,
    tip: {
      title: 'Seed 5',
      badge: 'untouched held-out',
      kv: [
        ['Original top-1', '85.67%'],
        ['0-step raw decode', '39.07%'],
        ['10-step official', '65.06%'],
        ['10-step head-only', '68.56%'],
        ['Gain', '+3.50 pp'],
        ['Head rel. L2, official', '0.877 → 0.882'],
        ['Head rel. L2, head-only', '0.282 → 0.204'],
      ],
    },
  },
  {
    label: 'Held-out mean',
    tag: 'seeds 3–5',
    base: 61.68,
    fix: 67.72,
    hero: true,
    tip: {
      title: 'Held-out mean, seeds 3–5',
      badge: 'n = 3',
      kv: [
        ['Original top-1', '85.58%'],
        ['0-step raw decode', '35.90%'],
        ['10-step official', '61.68%'],
        ['10-step head-only', '67.72%'],
        ['Gain', '+6.04 pp'],
        ['Head rel. L2, official', '0.877 → 0.873'],
        ['Head rel. L2, head-only', '0.257 → 0.190'],
      ],
      note: 'The rule was fixed before these seeds were run. One refinement run per seed; official run-to-run spread is ≈0.2 pp on seed 0.',
    },
  },
  {
    label: 'Seeds 1–2',
    tag: 'validation',
    base: 56.77,
    fix: 63.99,
    tip: {
      title: 'Seeds 1–2',
      badge: 'validation',
      kv: [
        ['Seed 1', '55.23% → 64.70% (+9.47 pp)'],
        ['Seed 2', '58.31% → 63.28% (+4.97 pp)'],
        ['Original top-1', '85.16% / 85.10%'],
      ],
      note: 'Seen before choosing the head-only rule over a broader 79-tensor rule, which gained only +3.95 / +3.14 pp here.',
    },
  },
  {
    label: 'Seed 0',
    tag: 'dev',
    base: 57.49,
    fix: 66.08,
    tip: {
      title: 'Seed 0',
      badge: 'dev',
      kv: [
        ['Original top-1', '85.07%'],
        ['0-step raw decode', '36.83%'],
        ['10-step official', '57.49%'],
        ['10-step head-only', '66.08%'],
        ['Gain', '+8.59 pp'],
        ['Head rel. L2, official', '0.856 → 0.843'],
        ['Head rel. L2, head-only', '0.295 → 0.216'],
      ],
      note: 'The RMS target 0.25 was tuned on this seed.',
    },
  },
];

function renderC3(fig: HTMLElement, tips: Tips) {
  const vmin = 50;
  const vmax = 90;
  const pos = (v: number) => (((v - vmin) / (vmax - vmin)) * 100).toFixed(2);
  const rows = C3_ROWS.map(
    (r, i) => `
      <button type="button" class="tc-row${r.hero ? ' is-hero' : ''}${i === 4 ? ' tc-row--sep' : ''}" data-i="${i}">
        <span class="tc-label">${esc(r.label)} <span class="tc-tag">${esc(r.tag)}</span></span>
        <span class="tc-track tc-track--line">
          <span class="tc-span tc-mark" style="left:${pos(r.base)}%;width:${(+pos(r.fix) - +pos(r.base)).toFixed(2)}%"></span>
          <span class="tc-dot tc-dot--base tc-mark" style="left:${pos(r.base)}%"></span>
          <span class="tc-dot tc-dot--fix tc-mark" style="left:${pos(r.fix)}%"></span>
        </span>
        <span class="tc-val"><span class="tc-val-base">${r.base.toFixed(1)}</span><span class="tc-val-arrow" aria-hidden="true">→</span><span class="tc-val-fix">${r.fix.toFixed(1)}%</span></span>
      </button>`,
  ).join('');

  const card = fragment(`
    <div class="tc-card tc-card--c3">
      <div class="tc-head">
        <div>
          <div class="tc-title" id="tc-c3-title">ViT-S CIFAR-10: rescaling the classifier head</div>
          <div class="tc-sub">Top-1 accuracy after 10 refine steps · only head.weight + head.bias rescaled</div>
        </div>
        <button type="button" class="tc-pill tc-pill--tip">+6.0 pp untouched</button>
      </div>
      <div class="tc-legend">
        <span class="tc-key"><i class="tc-key-dot" style="background:var(--tc-bar)"></i>10-step official</span>
        <span class="tc-key"><i class="tc-key-dot" style="background:var(--accent)"></i>10-step head-only</span>
      </div>
      <div class="tc-axis">
        <span></span>
        <span class="tc-axis-plot">
          <button type="button" class="tc-ref tc-ref--center" style="left:${pos(HO_ORIG)}%">original 85.6%</button>
        </span>
        <span></span>
      </div>
      <div class="tc-rows">
        ${rows}
        <div class="tc-overlay" aria-hidden="true"><i style="left:${pos(HO_ORIG)}%"></i></div>
      </div>
      <div class="tc-foot">Hover or tap a seed for accuracies, head error and split</div>
    </div>`);
  fig.prepend(card);

  card.querySelectorAll<HTMLElement>('.tc-row').forEach((row) => {
    tips.bind(row, C3_ROWS[Number(row.dataset.i)].tip, row.querySelector('.tc-dot--fix')!);
  });
  tips.bind(card.querySelector<HTMLElement>('.tc-ref')!, {
    title: 'Original accuracy',
    kv: [
      ['Seeds 3–5 mean', '85.58%'],
      ['Per seed', '85.29 / 85.77 / 85.67'],
    ],
    note: 'Uncompressed ViT-S top-1 on CIFAR-10.',
  });
  tips.bind(card.querySelector<HTMLElement>('.tc-pill--tip')!, {
    title: 'Head-only rescaling',
    kv: [
      ['Tensors', 'head.weight, head.bias'],
      ['Params', '3,850 (0.018% of 21.67M)'],
      ['Metadata', '8 bytes of fp32 scales'],
      ['Target RMS', '0.25 (tuned on seed 0)'],
    ],
    note: "Does not transfer to language: the same move on LM1B GPT-2's wpe (rms 0.017 → 0.25) cut its rel. L2 0.698 → 0.092 but worsened 10-step loss by +0.66 nats (8.78 → 9.44).",
  });
}

// ---------------------------------------------------------------------------

const RENDERERS: Record<string, (fig: HTMLElement, tips: Tips) => void> = {
  c1: renderC1,
  c2: renderC2,
  c3: renderC3,
};

export function mountThetaCharts(): void {
  document.querySelectorAll<HTMLElement>('figure.theta-chart[data-chart]').forEach((fig) => {
    const key = fig.dataset.chart!;
    const render = RENDERERS[key];
    if (!render || fig.dataset.ready !== undefined) return;
    fig.replaceChildren();
    const tips = new Tips(fig, `tc-${key}-tip`);
    render(fig, tips);
    fig.setAttribute('aria-labelledby', `tc-${key}-title`);
    fig.dataset.ready = '';
  });
}
