---
title: "Making adapters fire only where they should"
pubDate: 2026-12-25
description: "I tried plugging small external networks into a frozen model that fire only when they are needed, tested on Qwen3-4B and Anima."
author: "Naft San"
image:
  url: "/posts/csn/card.png"
  alt: "Left: CSN, the dragon has the pony's pale muzzle. Right: CSN with attention transport, the dragon has its own dark muzzle."
tags: ["machine learning", "diffusion", "lora", "language models"]
---

In my [previous article](/posts/relu2-continual/) I trained new facts into the "free" ReLU^2 neurons, the ones that are quiet on average text. I found them by precomputing on average text, that was the crucial trick, and facts went in with good recall. But the memory was capped and basically became a key-value store, so I wanted to scale it, add more neurons and make it better than just a lookup.

So my intuition was that instead of searching for free neurons inside the model, I can plug in my own, as an external network next to the MLP, not a LoRA, which adds to the residual stream only when the input is relevant to it. I called it CSN (Competitive Spherical-Cap Sub-Networks). The average text trick stays, now I use it to whiten the input, so that things common to all text don't dominate, and then each neuron has a direction and a threshold, and outside of it the output is exactly zero. And if several packs (one pack is one trained network) fire at once, they compete.

This looked promising on LLMs, I trained 6 packs separately on Qwen3-4B, just plugged them all in and got 72.9%, while merging 6 LoRAs with TIES got 57.1%.

Then I understood the technique is general and tried to make it work on DiTs, specifically Anima, with a few characters. MLP only worked bad, I asked for a bat pony and got a human girl, so I had to do dual stream and attach CSN to cross-attention too. But the character details still leaked, here the dragon got the pony's muzzle:

<figure>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/posts/csn/leak-dark.png" />
    <img src="/posts/csn/leak.png" width="1008" height="1054" alt="Top: the dragon and the pony generated separately. Bottom: generated together, the dragon has the pony&#x27;s pale muzzle." />
  </picture>
</figure>

So I introduced attention transport, which is a separate technique. A patch doesn't know whose face it is on, but every patch attends to the prompt, so each patch goes to the character whose name it attends to, and on the next step only that pack edits it in the MLPs. This greatly enhanced performance, and on detailed prompts it eliminated the leaking, an AI grader passed 6/18 images without it and 18/18 with it:

<figure>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/posts/csn/fixed-dark.png" />
    <img src="/posts/csn/fixed.png" width="1008" height="1054" loading="lazy" alt="The same scene before and with attention transport. The dragon has its own dark muzzle again." />
  </picture>
</figure>

It works on plain LoRAs too with no retraining, you just mark the trigger words, and on short prompts it went from 5/18 to 14/18:

<figure>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/posts/csn/lora-routing-dark.png" />
    <img src="/posts/csn/lora-routing.png" width="1924" height="858" loading="lazy" alt="Left: two averaged LoRAs. Right: the same LoRAs with attention transport, where the dragon&#x27;s pink hair is back." />
  </picture>
</figure>

[FreeFuse](https://future-item.github.io/FreeFuse/) and [TWLR](https://arxiv.org/abs/2612.21383) also route LoRAs by region, mine builds the map during the same run.

By the grader CSN and LoRA with attention transport are about the same, but it grades too coarsely to see the character details that LoRAs smear. Look at the bookstore (LoRA on the left, CSN on the right), the pony got animefied, the nose is smeared and the eyes got white circles of different size for some reason:

<figure>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/posts/csn/bookstore-faces-dark.png" />
    <img src="/posts/csn/bookstore-faces.png" width="1156" height="448" loading="lazy" alt="Bookstore scene, both with attention transport. LoRA on the left, CSN on the right." />
  </picture>
</figure>

The same grader also passed 17/18 images from the base model with no adapters, so I voted blind myself on 36 pairs, each character separately, and it was CSN 61, LoRA 7, tie 4.

Then I ran more benches and ablations on LLMs and found that CSNs in their current form compose poorly there, although they activate decently. A classifier that just picks one LoRA got 76.3%, a bit better than CSN, and when one answer needs two skills in a row CSN got 41/600 while summed LoRAs got 175/600.

What didn't work: composition on LLMs, prompts with only names (0/18), the trigger is case sensitive, and existing LoRAs can't be converted. Also it's only 3 characters and one model, and I was the only one voting.

So the LLM application needs some additional insight to make it work, while for DiTs it's a solid technique, demonstrated on Anima. I hope somebody tries attention transport on other models.

## Addendum

[CSN library and trainers](https://github.com/Nominy/csn) · [Attention transport for LoRAs, with ComfyUI nodes](https://github.com/Nominy/attention-transport) · [Experiment journal and training logs on Hugging Face](https://huggingface.co/datasets/Nafty/csn-journey)
