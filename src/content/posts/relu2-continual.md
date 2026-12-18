---
title: "Towards continual learning with ReLU^2"
pubDate: 2026-12-18
description: "Why SwiGLU hurts online learning and how ReLU^2 + a small 9.7 MB projector avoids catastrophic forgetting on 4B models."
author: "Naft San"
image:
  url: "/posts/relu2-continual/b1_counterfact_pareto.png"
  alt: "CounterFact 100 edits recall and ARC-C reasoning on Nemotron-4B"
tags: ["machine learning", "continual learning", "interpretability", "architecture"]
embed: "belief-charts"
---

Continual learning is the problem everybody tries to solve, but arrive at either a solution with a lot of downsides or just outright fail. I set out to explore the underlying architecture choices and determine the root cause of LLM catastrophic forgetting, and whether there is a hope to train it without fragile mixing of pretraining data, while achieving really solid recall results and no performance regressions.

So initial intuition was that at fault is polysemanticity of neurons, and that's pretty easy to spot, but why does it form? Can we have less of it? These were the hard questions. I probed the architecture details during inference and what stood out is that SwiGLU models (a lot of modern ones are SwiGLU) basically wreck monosemanticity of neurons, on all tokens, all neurons activate. While ReLU^2 models (I used Nemotron-Mini-4B-Instruct) are much more sparse on each token, so I rolled with it. And monosemanticity isn't bad, there are actually 0% dead neurons, so it's more like MoE.

However, even with ReLU^2, just training it wrecks basic grammar and reasoning, so I had to come up with an update rule. I precomputed a small 9.7 MB projector (Diag+Wood32) that tells what neurons are "boilerplate" and what are rare, and then during training passes updates to the rare ones. The projector sits in the last 8 layers' down_proj, plus I do 32 shared clusters. This approach is more practical than full rank because it has much less memory footprint.

Main result was achieving high recall on the CounterFact benchmark after 100 sequential edits, with no regressions on ARC-C and only small drift on FineWeb val loss. At the same time, without my approach, just training with Online-LoRA or SGD wrecked performance of general reasoning and text prediction. This approach also somewhat worked on the tested SwiGLU model Qwen3.5-4B, but much worse than Nemotron 4B.

<figure class="belief-chart" data-chart="b1">
<noscript><img src="/posts/relu2-continual/b1_counterfact_pareto.png" alt="CounterFact 100 edits recall and ARC-C reasoning on Nemotron-4B" loading="lazy" decoding="async"></noscript>
</figure>

I tried training on 200 FineWeb docs and 30 self-generations, retention reached 115%, ARC even improved 2.5%, while LoRA and SGD collapsed on self-gen.

<figure class="belief-chart" data-chart="b2">
<noscript><img src="/posts/relu2-continual/b2_200doc_and_selfgen.png" alt="30 self-generated turns and 200 FineWeb docs on Nemotron-4B" loading="lazy" decoding="async"></noscript>
</figure>

Also I ran comparisons of SwiGLU and ReLU^2 on a small 33M pretrain on FineWeb, and ReLU^2 was even slightly better and followed the performance on online learning the same as the bigger model, so it scales and works.

<figure class="belief-chart" data-chart="b3">
<noscript><img src="/posts/relu2-continual/b3_33m_causal_and_rank.png" alt="33M scratch ReLU^2 vs SwiGLU sparsity and pretrain loss" loading="lazy" decoding="async"></noscript>
</figure>

What didn't work: long phrases had low recall, multi-hop reasoning doesn't work because I'm updating late layers, though it improves with CoT, and the memory acquired in such a way is capped, though I hope it can be addressed.

I hope this approach can be developed further and generally raise interest into the cleanliness of ReLU^2 models and what can be done with them to achieve continual learning. My approach also enables great interpretability, and suggests we may be able to mechanically combine, read and revert different memories or rather "beliefs".

## Addendum

[Code and raw results](https://github.com/Nominy/relu2-diag-woodbury)
