---
title: "Making reasoning models stop yapping early"
pubDate: 2026-12-17
description: "I tried predicting when a reasoning model's answer will stop changing using a small probe on its middle layers, tested on Qwen3.5-4B and Huginn-3.5B."
author: "Naft San"
image:
  url: "/posts/kl-voi/v3_live_gpu.png"
  alt: "Live GPU time and accuracy on Qwen3.5-4B with a mid-layer KL probe"
tags: ["machine learning", "reasoning", "test-time compute", "interpretability"]
embed: "voi-charts"
---

Chain of thought reasoning always fascinated me in a way it works, and i learned pretty quickly, during tinkering with first open weights reasoning models, that it was basically reasoning with yapping, like 4K tokens of yapping, 16K, 64K. And models rarely knew when to stop early and would overthink, so you waste tokens and sometimes even have degraded performance because model would talk itself into hallucination or thinking that you are asking a trick question, even though it is very simple.

At later time, just of recently, looped models ([Huginn-3.5B](https://arxiv.org/abs/2502.05171)) also gained traction, while being presented open weights sparsely yet, i also thought that there should be a more efficient way to do it.

So my intuition was that because of training on fixed lengths, models lack intuition of the hardness of the problem. But at the same time it shouldve been easy for them no? Entropy of the answer tells it all. But as it turned out, its not always right. I examined the takes on this issue, and found out that examining entropy doesnt work when questions are unanswerable, not only hard (on Huginn-3.5B SQuAD 2.0, entropy actually correlated negatively, -0.29, with whether extra compute changed the answer). And it actually makes it worse, because model would talk itself into hallucination instead of acknowledging its inability to answer (on Qwen3.5-4B unanswerable SQuAD 2.0 questions, letting it think all the way dropped accuracy from 60% to 30%). Another approach i also examined is just... trying to stop early and there is actually attempts to do it at inference time ([DEER](https://arxiv.org/abs/2504.15895), [Dynasor](https://arxiv.org/abs/2412.20993), [EAT](https://arxiv.org/abs/2509.26522), [ES-CoT](https://arxiv.org/abs/2509.14004), [LearnStop](https://arxiv.org/abs/2606.30852)), and i thought that was it, that was the answer, but it isnt widely adopted, so i examined the cons, and its generally just awkward because you need to rewind answer if you need extra passes, etc. (especially models kinda like Qwen3.5-4B where 24 out of 32 layers are GatedDeltaNet).

So my approach was to basically train a smol linear probe on the frozen model's rollouts. So say you ask "if i force model to answer right now vs. letting it finish, how much does the answer actually change?", its KL divergence (i call it KL-VOI, short for Value of Information, because that KL gap is literally how much expected loss you save by keeping thinking). It wont need any forks at inference time, and its fully self-supervised during offline probe training.

However when i tried it, it failed, i tried sticking it at last layer (0.465 AUROC on ARC, 0.479 on SQuAD 2.0, basically a coin flip). Why? Well that was not that hard to infer from what the layer is doing, and its just predicting tokens, it doesnt have that rich latent state. So i took more layers running average (over the last 32 tokens), specifically layers 16 to 28.

<figure class="voi-chart" data-chart="v1">
<noscript><img src="/posts/kl-voi/v1_layers.png" alt="Probe accuracy by layer depth and fixed token count" loading="lazy" decoding="async"></noscript>
</figure>

And this worked on Qwen3.5-4B (MATH-500 was completely unseen during probe training):

<figure class="voi-chart" data-chart="v2">
<noscript><img src="/posts/kl-voi/v2_offline.png" alt="Qwen3.5-4B offline benchmarks and training target comparison" loading="lazy" decoding="async"></noscript>
</figure>

Then i ran it live on my RTX 5060 Ti (same stopping threshold on all 4 tasks, 10.95 tok/s with the hook vs 10.90 tok/s plain):

<figure class="voi-chart" data-chart="v3">
<noscript><img src="/posts/kl-voi/v3_live_gpu.png" alt="Live GPU wall-clock time and accuracy on Qwen3.5-4B" loading="lazy" decoding="async"></noscript>
</figure>

Does it work beyond chain of thought? Yes it does. I tried same approach on vertical looping with frozen Huginn-3.5B (a tiny 5.4M head trained for 7 minutes on FineWeb, reading only the loop hidden state) and it beat every other approach, getting 0.710 on token difficulty vs 0.633 for entropy and 0.444 for Huginn's own latent-diff heuristic, plus 54.6% on LAMBADA at 12 loops vs 54.0% and 53.1%:

<figure class="voi-chart" data-chart="v4">
<noscript><img src="/posts/kl-voi/v4_vertical_and_qwen3.png" alt="Huginn-3.5B vertical looping and Qwen3-4B-Instruct short CoT" loading="lazy" decoding="async"></noscript>
</figure>

What didnt work:
This approach mainly shines on long reasoning, when the model writes short direct solution (like Qwen3-4B-Instruct writing ~287 tokens on math, where EAT gets 0.675 on GSM8K and 0.445 on MATH-500 vs my 0.613 and 0.414), other simple approaches work better, but with long thinking mine wins in efficiency.

But currently is the age of long thinking and big models with huge vocabularies, and i hope this approach could work at such level some day.

## Addendum

[Code and raw results](https://github.com/Nominy/kl-voi-halting) · [Probe weights (Qwen3.5-4B and Huginn-3.5B)](https://huggingface.co/Nafty/kl-voi-probes)
