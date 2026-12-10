---
title: "Notes on Theta-200M: weight error, 1D sensitivity, and refinement"
pubDate: 2026-12-10
description: "Local checks of Weight Space Labs' theta-200m weight autoencoder on stock GPT-2, a small local transformer, and their ViT-S and GPT-2 zoos: weight-space metrics vs. language loss, 1D sensitivity, window refinement, and a ViT-S classifier-head diagnostic."
author: "Naft San"
image:
  url: "/posts/theta-200m/nafty1_metrics_vs_function.png"
  alt: "GPT-2 124M weight compression vs. language loss"
tags: ["machine learning", "weight space", "autoencoders", "gpt-2"]
embed: "theta-charts"
---

Weight Space Labs released Theta (200M/1B/3B, MIT) with clean vision and language evaluation zoos. I ran local checks on their smallest checkpoint, `theta-200m` (1B and 3B were not tested), on one 16GB GPU across stock GPT-2, a small transformer trained locally, and their ViT-S and small GPT-2 zoos. Two things already work: with LAPE zeroed (no name or position conditioning), weight-space R² lands close to their reported median on the local transformer; on stock GPT-2 with 1D norms and biases exact, `theta-200m` avoids severe amplitude-matched PCA logit blowups by a wide margin even when matrix error is higher. Metrics and language loss still decouple: full raw decode scores worse than uniform guessing despite standard HF naming in LAPE (held-out status unknown), and at 2× payload every weight-AE decode still sits above a held-out unigram baseline and behind INT8, even with exact 1D or heavily damped PCA.

<figure class="theta-chart" data-chart="c1">
<noscript><img src="/posts/theta-200m/nafty1_metrics_vs_function.png" alt="GPT-2 124M weight compression vs. language loss" loading="lazy" decoding="async"></noscript>
</figure>

## 1D sensitivity and window refinement

A tiny set of 1D parameters explains much of the raw GPT-2 loss jump: LayerNorm weights span orders of magnitude, corrupting only 1D terms spikes layer-3 residual activations severalfold, and restoring norms and biases removes most of the gap. Interactions are non-additive; restoring all MLP weights alone can make loss worse. The pattern is architecture dependent: my local RMSNorm transformer has narrow norm weights and almost no jump. In the official notebook, long-window relative squared error likely lets multi-window matrices dominate updates while small norms drift backward in weight space across six ViT-S seeds and two LM1B GPT-2 models; restoring 0-step norms does not help ViT-S accuracy and is mixed on the two LM1B models.

<figure class="theta-chart" data-chart="c2">
<noscript><img src="/posts/theta-200m/nafty2_scale_bottlenecks.png" alt="1D sensitivity in GPT-2 and window refinement drift" loading="lazy" decoding="async"></noscript>
</figure>

## Isolating the ViT-S classifier head

On ViT-S CIFAR-10, ten steps of latent refinement recover a large chunk of raw decode accuracy, showing the latent space carries usable classifier features. The bottleneck is the tiny head at 0.018% of parameters: small amplitude inside one long window leaves reconstruction error almost flat after ten steps. After tuning a minimum-RMS target on seed 0 and choosing a head-only rule over a broader 79-tensor rule after seeing seeds 1–2, rescaling only the two head tensors before encoding and dividing back after decoding improved ten-step accuracy on three untouched seeds (3–5) too. Accuracy still trails the original model; the same move hurt GPT-2 positional embeddings, so it works as a diagnostic of per-tensor scale imbalance, not a drop-in trick.

<figure class="theta-chart" data-chart="c3">
<noscript><img src="/posts/theta-200m/nafty3_vit_head_mechanism.png" alt="ViT-S CIFAR-10 rescaling the classifier head" loading="lazy" decoding="async"></noscript>
</figure>

One implementation detail matters for GPT-2: Hugging Face aliases `wte` and `lm_head`, so `pipe.encode()` encodes both copies independently; averaging the two decoded copies gave clear gains on three of four runs tested (with a small -0.16 nat shift on LM1B seed 0, near run-to-run noise), and single-copy deduplication showed the same pattern on the three runs tested. These checks suggest three things to try in larger or future autoencoders: per-tensor scale normalization, sensitivity-aware refinement weighting, and tied-parameter deduplication. Full tables, search history, scripts, and negative results (including a null cross-architecture layer-role probe) are in the [companion appendix](#technical-appendix--ablation-logs-weightspacelabstheta-200m).

---

## Technical Appendix & Ablation Logs (`weightspacelabs/theta-200M`)

Companion data, negative controls, and ablation tables for our local evaluation of Weight Space Labs' smallest open checkpoint, `weightspacelabs/theta-200M` (`wsl-theta==1.0.1`, MIT, released Dec 8, 2026; `theta-1B` and `theta-3B` were not tested). All experiments ran locally on a single RTX 5060 Ti 16GB.

---

### 1. GPT-2 124M: Weight-Space Error vs. Language Loss

Evaluated on 32,768 FineWeb-10B validation tokens (`offset_tokens=50_000_000`, `64 × 512`, GPT-2 BPE) using stock `openai-community/gpt2` (`12L × 768`). Stock GPT-2 has `149/149` exact parameter-name matches in Theta's LAPE store (which reflects standard Hugging Face naming conventions; held-out status relative to Theta's 50,000-model pretraining pool is unknown). All 51 2D weight matrices have inner dimension `768` or `3072` (multiples of `256`), giving `2×` payload compression (`256 → 128`) along the 256-wide token axis (excluding the decoder, LAPE store, and exact 1D side-channel where used).

#### 1.1 Baselines & Functional Loss

The held-out unigram baseline is fit on the 50,000,000 strictly prior tokens of the same FineWeb shard (`[0 : 50_000_000]`, zero overlap with validation) with Laplace smoothing (`alpha ∈ {1.0, 0.1, 0.01}` all give `7.5783` nats; in-sample val unigram reference is `7.0123`).

| Method | 1D Norms/Biases | FineWeb Val Loss (nats) | Delta vs. Original |
|---|---|---:|---:|
| Original `gpt2` (uncompressed, PPL `33.45`) | Original | `3.5100` | `0.0000` |
| Reference: `2×` INT8 symmetric quant (payload only) | Quantized | `3.6914` | `+0.1814` |
| Held-out unigram baseline (50M prior train tokens) | — | `7.5783` | `+4.0683` |
| Per-tensor `256 → 128` PCA × `0.25` (bracketed min) | Exact | `8.6263` | `+5.1163` |
| Zero-shot `Theta-200M` (`s = 1.00`, `rms_r = 0.769`) | Exact | `8.8098` | `+5.2998` |
| Uniform random baseline (`ln(50257)`) | — | `10.8249` | `+7.3149` |
| Random orthogonal `256 → 128` × `0.85` (1 seed, min of grid) | Exact | `14.0603` | `+10.5503` |
| Raw `Theta-200M` decoded (end-to-end) | Decoded | `18.3746` | `+14.8646` |
| Per-tensor PCA (RMS-matched per tensor to Theta) | Exact | `20.8219` | `+17.3119` |
| Per-tensor `256 → 128` PCA (`s = 1.00`, unshrunk) | Exact | `22.3891` | `+18.8791` |

#### 1.2 All-2D Matrix Error (`n = 51`) & Bracketed Shrinkage Sweep

All-2D (`n = 51`) matrix error: per-tensor PCA `rel_l2` mean `0.5709` (median `0.5960`, mean `rms_r = 0.8143`) vs. `Theta-200M` mean `0.6299` (median `0.6465`, mean `rms_r = 0.7689`). Global `256 → 128` PCA across `gpt2` (`s=1.00`, 1D exact) gives `19.9178`.

| Shrinkage `s` | Per-Tensor PCA Loss (`eff_rms_r`) | RandOrtho (1 seed) Loss (`eff_rms_r`) | `Theta-200M` Loss (`eff_rms_r`) |
|---:|---:|---:|---:|
| `1.00` | `22.3891` (`0.814`) | `14.9731` (`0.707`) | `8.8098` (`0.769`) |
| `0.85` | `13.8776` (`0.692`) | `14.0603` (`0.601`) | `8.8912` (`0.654`) |
| `0.75` | `11.0511` (`0.611`) | `16.4023` (`0.530`) | `9.0921` (`0.577`) |
| `0.65` | `9.9721` (`0.529`) | `17.6477` (`0.460`) | — |
| `0.55` | `9.6982` (`0.448`) | `16.4448` (`0.389`) | — |
| `0.45` | `9.5913` (`0.366`) | `15.2437` (`0.318`) | — |
| `0.35` | `8.9733` (`0.285`) | — | — |
| `0.25` | `8.6263` (`0.204`) | — | — |
| `0.15` | `8.7590` (`0.122`) | — | — |
| `0.05` | `10.0039` (`0.041`) | — | — |

Summary: At matched weight amplitude (`rms_r ≈ 0.77`), `Theta-200M` (`8.81`) avoids the severe logit explosions of linear PCA (`20.82` RMS-matched, `22.39` raw) despite higher matrix `rel_l2`. Heavily damping PCA 2D weights by `4×` (`s = 0.25`, `eff_rms_r = 0.204`, chosen on this val split) reaches `8.63`, slightly below Theta (`8.81`; note Theta's shrinkage curve was swept only down to `0.75`, where it rose monotonically from `8.81 → 8.89 → 9.09`). Both sit above the held-out unigram baseline (`7.58`).

---

### 2. Unseen Local Architecture (`CleanLM` 33.5M) & Null Layer-Role Probe

`CleanLM` (`8L`, `d=384`, `h=6`, `d_ff=1024`, RoPE, QKNorm, SwiGLU, RMSNorm, trained locally for 65.5M FineWeb-10B tokens with Muon; `val_loss = 4.1480`) uses a custom architecture and parameter naming not present in Hugging Face. Evaluated with LAPE zeroed (`lape = zeros(512)` for every tensor; tensor shapes are still passed to the tokenizer for chunking/unchunking):

- Weight-space reconstruction: `R² = 0.7018`, close to the `0.70` median reported for `Theta-200M` in Weight Space Labs' release notes.
- Functional FineWeb val loss: `4.1480` original → `9.5034` raw null-LAPE decode (`9.4523` with 1D exact).

#### Null Result: Cross-Architecture Layer-Role Linear Probe
An earlier draft probed cross-architecture layer-role transfer (`GPT-2 ↔ CleanLM`) on null-LAPE tensor means. Review caught a label-mapping asymmetry (`CleanLM` `n1.w`/`n2.w` mapped to `other`, giving 4 balanced 2D classes with `25%` chance on `CleanLM` vs. 5 classes with `34.2%` majority class on `GPT-2`). On the corrected balanced 4-class 2D-only split (`n = 32` tensors), `GPT-2 → CleanLM` Ridge accuracy is `9/32` (`28.1%`) vs. `8/32` (`25.0%`) chance (`p ≈ 0.43`, one-sided binomial), and within-`GPT-2` role probing favors raw 256-d token means (`75.0%`) over Theta latents (`55.6%`). This probe is a null result and excluded from the main post.

---

### 3. Causal Knock-In / Knock-Out Matrix & Residual Profiles

#### 3.1 `gpt2-124M` Causal Matrix (`orig = 3.5100`, `raw dec = 18.3746`)
Parameter denominators: `124,439,808` tied (`wte` shared with `lm_head`) / `163,037,184` untied (as serialized by `pipe.encode`). `ln_f.weight` spans `0.004..17.419` (`4,355×`); `h.*.ln_2.weight` spans `0.015..1.418` (`95×`).

| Tensor Group | Params (`% tied` / `% untied`) | Knock-In (`Orig → break grp`) | Knock-Out (`Dec → restore grp`) |
|---|---:|---:|---:|
| `all_ln_w` | `19,200` (`0.0154%` / `0.0118%`) | `15.6131 (+12.10)` | `9.6015 (-8.77)` |
| `all_ln_b` | `19,200` (`0.0154%` / `0.0118%`) | `7.2162 (+3.71)` | `16.0102 (-2.36)` |
| `all_1d` (norms + biases) | `121,344` (`0.0975%` / `0.0744%`) | `13.7186 (+10.21)` | `8.8098 (-9.56 = 64.3% gap)` |
| `wte + lm_head` | `38,597,376` tied (`31.0%`) / `77,194,752` untied (`47.3%`) | `27.0100 (+23.50)` | `13.0325 (-5.34)` |
| `all_mlp` | `56,669,184` (`45.5%` / `34.8%`) | `14.2067 (+10.70)` | `38.1940 (+19.82 worse)` |

Note the strong non-additivity: restoring all MLP matrices alone on the decoded model raises loss from `18.37 → 38.19`.

#### 3.2 Causal Layer-by-Layer Residual RMS Ratios (`decoded / original`, `L0..L12`, 4,096 tokens)
- Full raw decode: `[0.82, 0.73, 2.31, 6.14, 5.50, 5.17, 5.17, 4.81, 4.48, 4.16, 3.70, 2.87, 0.43]`
- `all_1d` knock-in only (all 2D exact): `[1.00, 1.34, 1.96, 5.29, 4.84, 4.17, 4.42, 3.95, 3.63, 3.24, 2.80, 2.16, 1.12]`
- `all_ln_w` knock-in only (all other weights exact): `[1.00, 1.15, 1.26, 2.37, 2.28, 2.02, 2.63, 2.31, 2.08, 1.83, 1.60, 1.27, 1.07]`
- `all_ln_w` knock-out (restore LN weights on decoded): `[0.82, 0.55, 1.28, 8.16, 7.89, 7.50, 7.10, 6.75, 6.35, 5.91, 5.28, 4.11, 0.13]`

#### 3.3 Architecture-Dependence Control (`CleanLM` 33.5M & `eval-zoo-gpt2-lm1b`)
High 1D sensitivity is specific to models with wide outlier LayerNorm weights:

| Model | Norm Weight Range (`std`) | Orig Loss | Raw Dec Loss | `norm_w` Knock-In | `norm_w` Knock-Out | `all_1d` Knock-In | `all_1d` Knock-Out |
|---|---|---:|---:|---:|---:|---:|---:|
| `gpt2-124M` | `[0.004, 17.419]` | `3.5100` | `18.3746` | `15.6131 (+12.10)` | `9.6015 (-8.77)` | `13.7186 (+10.21)` | `8.8098 (-9.56)` |
| `CleanLM` 33.5M (RMSNorm) | `[0.233, 1.862]` (`0.226`) | `4.1480` | `9.5034` | `4.1763 (+0.03)` | `9.4523 (-0.05)` | `4.1763 (+0.03)` | `9.4523 (-0.05)` |
| `gpt2-lm1b model_01` | `[0.227, 2.191]` (`0.322`) | `7.6210` | `10.2535` | `7.6172 (-0.00)` | `10.2715 (+0.02)` | `7.7130 (+0.09)` | `10.2353 (-0.02)` |

---

### 4. Window Refinement Drift Across 6 ViT-S Seeds & 2 LM1B Seeds

`notebooks/refine.ipynb` Cell 6 optimizes latents over `[2048, 256]` multi-tensor windows (`10` Adam steps, `lr = 0.05`) using the unweighted mean of per-window relative squared error:
```python
errors = ((decoded - tokens) ** 2 * mask).sum((1, 2)) / ((tokens ** 2) * mask).sum((1, 2))
```
Because `tokens` packs up to 2,048 consecutive 256-weight tokens per window (`50` windows for ViT-S), large multi-window 2D matrices span most tokens and likely dominate updates while near-exact 1D norm tensors drift in weight space:

| Model & Seed | Role `rel_l2` 0-Step → 10-Step (`% change`) | Functional Check: 10-Step Official → Restore 0-Step `norm.w` → Restore Exact 1D |
|---|---|---|
| `ViT-S model_00` (`norm.w`) | `0.0265 → 0.0472` (`+78.1%`) | `57.49% → 57.01% → 56.67%` (no gain) |
| `ViT-S model_01` (`norm.w`) | `0.0261 → 0.0474` (`+81.3%`) | — |
| `ViT-S model_02` (`norm.w`) | `0.0277 → 0.0476` (`+71.8%`) | — |
| `ViT-S model_03` (`norm.w`) | `+90.1%` | `58.98% → 58.89% → 58.92%` (no gain) |
| `ViT-S model_04` (`norm.w`) | `+85.4%` | `61.00% → 60.18% → 60.77%` (no gain) |
| `ViT-S model_05` (`norm.w`) | `+78.9%` | `65.06% → 64.30% → 63.91%` (no gain) |
| `LM1B model_00` (`ln.w` / `ln_f.w` / `wte`) | `ln.w +34.1%`, `ln_f.w +39.4%`, `wte -53.2%` | `8.794 → 8.986 → 8.932` (no gain) |
| `LM1B model_01` (`ln.w` / `ln_f.w` / `wte`) | `ln.w +31.2%`, `ln_f.w +4.4%`, `wte -57.7%` | `9.755 → 9.686 → 9.638` (`-0.07` / `-0.12`) |

Conclusion: 1D `norm.w` drift during 10-step refinement is reproducible across all 6 ViT-S seeds and both LM1B seeds. Restoring 0-step or exact 1D norms after refinement does not improve ViT-S accuracy and gives mixed results on the two LM1B models (`+0.19` worse on `model_00`, `-0.07`/`-0.12` better on `model_01`).

---

### 5. ViT-S CIFAR-10 Classifier-Head Ablation & Complete Search History

Scaling only `head.weight` (`[10, 384]`) and `head.bias` (`[10]`) — `3,850` parameters (`0.018%` of `21.67M`, `8` bytes of float32 scale metadata) — to `rms = 0.25` (target inherited from dev seed 0 tuning) before `pipe.encode` + official 10-step `refine.ipynb`, then dividing back after `pipe.decode` (single refinement run per seed; run-to-run official spread is `≈0.2pp` on `model_00`, e.g., `57.30%` vs `57.49%` across runs):

| Split & Seed (`orig` top-1) | 0-Step Raw | 10-Step Official | 10-Step `head`-Only | Gain | `head` `rel_l2` (0st → Off10 vs H0 → H10) |
|---|---:|---:|---:|---:|---|
| Dev: `model_00` (`85.07%`) | `36.83%` | `57.49%` | `66.08%` | `+8.59 pp` | `0.856 → 0.843` vs `0.295 → 0.216` |
| Val: `model_01` (`85.16%`) | `27.30%` | `55.23%` | `64.70%` | `+9.47 pp` | `— → 0.769` vs `— → 0.173` |
| Val: `model_02` (`85.10%`) | `33.86%` | `58.31%` | `63.28%` | `+4.97 pp` | `— → 0.846` vs `— → 0.179` |
| Held-out: `model_03` (`85.29%`) | `32.81%` | `58.98%` | `68.11%` | `+9.13 pp` | `0.892 → 0.883` vs `0.276 → 0.193` |
| Held-out: `model_04` (`85.77%`) | `35.83%` | `61.00%` | `66.50%` | `+5.50 pp` | `0.861 → 0.854` vs `0.213 → 0.173` |
| Held-out: `model_05` (`85.67%`) | `39.07%` | `65.06%` | `68.56%` | `+3.50 pp` | `0.877 → 0.882` vs `0.282 → 0.204` |
| Untouched Held-Out Mean (`m03–m05`, `n=3`) | `35.90%` | `61.68%` | `67.72%` | `+6.04 pp` | `0.877 → 0.873` vs `0.257 → 0.190` |

#### Search History & Negative Controls
1. Scaling all ViT-S tensors to `0.25` (dev `m00`): 0-step dropped `36.83% → 16.24%`.
2. Scaling `norm.w` down to `0.20` (dev `m00`): 0-step dropped `36.83% → 14.92%` (`norm.w` `rel_l2` `0.048 → 0.122`).
3. 79-tensor small-tensor floor (`numel ≤ 100k`, `rms < 0.25`, `316` bytes): tuned on `m00` (`+11.23pp`: `57.30% → 68.53%`), then evaluated on `m01`/`m02` (`+3.95pp` / `+3.14pp`, mean `+3.55pp`). That validation drop motivated isolating the 2-tensor `head`-only rule (which is why `m01`/`m02` are labeled validation and `m03`–`m05` were run once as an untouched held-out check).
4. Language non-transfer control: scaling `eval-zoo-gpt2-lm1b`'s `wpe` (`rms = 0.017`) to `0.25` reduced `wpe` `rel_l2` (`0.698 → 0.092`) but worsened `model_00` 10-step loss by `+0.66` nats (`8.78 → 9.44`).

---

### 6. Tied Embeddings & Trajectory Notes

#### 6.1 Tied Embeddings (`wte` & `lm_head`, zero hyperparameters)
`pipe.encode(gpt2)` encodes aliased `wte` and `lm_head` separately (`||lm_head - wte||_F = 178.4` on 124M raw):
- `gpt2-124M` raw (`18.3746`): single-copy dedup (`lm_head = wte`) = `16.5796` (`-1.80`); 2-view average = `14.7789` (`-3.60`).
- `gpt2-124M` 10-step (`14.0071`): 2-view average = `11.5327` (`-2.47`).
- `LM1B model_00` 10-step (`8.794`): single-copy dedup = `8.639` (`-0.16`, small / near run-to-run noise); 2-view average = `8.632` (`-0.16`, also small / near run-to-run noise).
- `LM1B model_01` 10-step (`9.755`): single-copy dedup = `8.653` (`-1.10`); 2-view average = `8.880` (`-0.88`).

#### 6.2 Trajectory Geometry & Interpolation (`eval-zoo-gpt2-lm1b`)
- `model_00` checkpoints (`step ∈ {200, 1000, 2000, 4000, 6000, 10000}`): latent L2 distance from `step_200` = `[0.000, 0.708, 1.079, 1.431, 1.605, 1.734]`; path straightness `0.828` (raw token mean `0.958`).
- Same-run `step_2000 ↔ step_10000` (`α ∈ {0, 0.25, 0.5, 0.75, 1}`): raw lerp `[7.63, 7.73, 7.67, 7.53, 7.55]`; Theta latent lerp `[8.51, 8.91, 9.49, 9.60, 9.82]`.
- Cross-seed `model_00 ↔ model_01` (`step_10000`): raw lerp `[7.55, 8.49, 9.66, 7.85, 7.62]`; Theta latent lerp `[9.82, 11.14, 11.67, 11.55, 10.25]`.

---

### 7. Scripts & Raw JSON Outputs
- `run29/autopsy_theta_200m.py` → `run29/results/autopsy_theta_200m.json`
- `run29/theta_positive_probes.py` → `run29/results/theta_positive_probes.json`
- `run29/theta_scale_floor_test.py` → `run29/results/theta_scale_floor_test.json`
- `run29/verify_scale_floor_multiseed.py` → `run29/results/verify_scale_floor_multiseed.json`
- `run29/theta_rigorous_controls.py` → `run29/results/theta_rigorous_controls.json`
- `run29/theta_round2_fixes.py` → `run29/results/theta_round2_fixes.json`
- `run29/build_nafty_theta_post.py` → `run29/nafty_blog_export/theta_post_preview.html` & `charts/nafty1..nafty3.png`
