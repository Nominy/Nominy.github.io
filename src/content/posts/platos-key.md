---
title: "Qwen read “Italy” and answered “Ottawa”"
pubDate: 2026-12-12
description: "I replaced one hidden state in Qwen with a vector built from Wikipedia word counts. It worked nearly as often as using a second language model, but on different questions."
author: "Naft San"
image:
  url: "/posts/platos-key/canada.png"
  alt: "Replacing Qwen’s hidden state at Italy with one vector for Canada changes Rome to Ottawa for the capital and to Toronto for the largest city."
tags: ["machine learning", "interpretability", "language models"]
---

Rome is both the capital of Italy and its largest city. In Canada those are two different places.

I gave Qwen2.5-3B three examples, then asked it to complete “The capital city of Italy is”. In a separate prompt I asked for Italy’s largest city. Qwen answered Rome both times.

I ran the same prompts again. At layer 10, I replaced the vector at the end of *Italy* with one I’d made for *Canada*. I used exactly the same vector both times.

<figure>
  <img src="/posts/platos-key/canada.png" width="1800" height="960" alt="The capital city of Italy is: Rome before the swap, Ottawa after. The largest city in Italy is: Rome before, Toronto after." />
  <figcaption>The strip shows the 512 values in the Canada vector before mapping. Three examples per prompt omitted.</figcaption>
</figure>

The part I like about Toronto is that it rules out the simplest account of Ottawa. If I’d just found a way to make Qwen say “Ottawa”, I’d expect to get Ottawa twice.

## Where the vector came from

In [Plato’s Key](https://hazyresearch.stanford.edu/blog/2026-11-25-platos-key), Hazy Research took a hidden state from one language model, rotated and rescaled it, and put it into another. The second model could then answer a question about the first model’s subject. I wanted to know how much work the first model was doing.

I tallied the words around mentions of *Canada* in English Wikipedia, ten words on either side. I did this for thousands of subjects, gave extra weight to words that were unusually common around each subject, and compressed the table with SVD. That left me with 512 numbers per subject. No gradient descent went into making them.

To put those vectors into Qwen, I fit a single rotation and scale on 1,960 facts. I kept Qwen’s weights frozen and tested on different subjects. For comparison, I fit a separate map using hidden states from SmolLM3-3B. I only tested facts both models could already answer.

## Fifteen swaps apart

Across 921 swaps, Qwen gave the intended answer 544 times with the Wikipedia vector and 559 times with SmolLM3’s. Shuffling which subject got which Wikipedia vector cut that to 46.

SmolLM3’s 1.6-point lead was too small to call. The 95% interval for Wikipedia’s score minus SmolLM3’s ran from −5.7 to +2.6 points, resampling by donor subject.

What caught my eye was how often only one of the two worked. The Wikipedia vector succeeded on 117 swaps where SmolLM3’s failed. The reverse happened 132 times.

So I went back to the facts I’d used to fit the map. I’d held out *subjects*, but the same *answer* could come up again. Take Namba Station. It was new to the map, but Japan had already come up as the country of Kyoto University.

<figure>
  <img src="/posts/platos-key/answers.png" width="1800" height="1080" loading="lazy" alt="With Qwen answering, Wikipedia versus SmolLM3 scored 67.9% versus 67.6% on repeated answers and 19.6% versus 29.8% on new ones. With SmolLM3 answering, Wikipedia versus Qwen scored 62.2% versus 60.7% and 16.7% versus 36.9%, respectively." />
  <figcaption>Each model took a turn answering the same 921 questions. An answer counts as repeated only if it appeared for the same kind of question when I fit the map.</figcaption>
</figure>

Repeated answers accounted for 753 of the 921 swaps. On those, the Wikipedia vector did about as well as a hidden state from the other model. On the remaining 168, the hidden state won by 10 percentage points with Qwen answering and 20 with SmolLM3.

The average also depended on what I counted. There were 126 questions about which continent a landmark is on, but only six about a country’s largest city. Giving equal weight to the 18 question types with at least five swaps put the hidden state ahead by 6.5 and 13.3 points.

I also paired Qwen with Falcon3. With three examples in the prompt, Wikipedia narrowly outscored Falcon3 as a donor for Qwen, though the interval included zero. Without examples, Wikipedia trailed by 14 points with Qwen answering and 24 with Falcon3. Fewer facts qualified for that test (316 swaps per direction), so I can’t pin the difference on the examples alone.

## Back to Canada

Qwen already knew both facts about Canada. What I could replace was the signal it used to retrieve them. A table of word counts carried enough information for Qwen to pick a different city depending on the question.

I picked Ottawa and Toronto because they make that easy to see. They’re a poor guide to how often it works. Neither answer had come up for its question type when I fit the map. Of the 168 swaps like that, the Wikipedia vector worked 33 times. Those were two of them.

## Addendum

[Plato’s Key from Corpus Statistics](/posts/platos-key/preprint.pdf) · Vladyslav Sapkovych · Full preprint (PDF, 13 pages)

[Code and reproduction guide](https://github.com/Nominy/platos-key-donors) · [Vectors and fitted maps](https://huggingface.co/Nafty/platos-key-donors) · [Dataset and per-swap results](https://huggingface.co/datasets/Nafty/platos-key-benchmark)
