# Our own language model

`public/meaning-v1.bin` tells the app which phrases mean nearly the same thing in job posts and CVs. It is
used by `src/lib/library/meaning.ts` when a resume is tailored. It runs in the browser: no AI call, no cost,
and nothing about the person is sent anywhere.

- 13,980 words, 96 numbers per word, 4 bits per number: 0.8 MB.
- A text is the sum of its words. Louder words matter more, and the training decides how loud each one is.

## How good is it

Each test gives one job requirement and eight CV lines, and asks which line answers it. The pairs are
hand-written so that the right answer shares almost no words with the question. `pairs-tuning.json` was used
to make choices while training. `pairs-unseen.json` was run once, after the last training run. The app adds
word matching on top of the model, and that is the row called "Ours".

| Right line picked first | Tuning set (95) | Unseen set (64) |
| --- | --- | --- |
| Counting shared words | 21% | 6% |
| all-MiniLM-L6-v2 (about 90 MB) | 69% | 58% |
| Ours (0.8 MB) | 73% | 56% |

So it is close to a model 100 times its size, and still wrong often enough that the app shows matches as a
guide and lets the person change every choice. Guessing would score 13%.

## What it learned from

- Names, other names and descriptions of about 13,900 skills from ESCO. This service uses the ESCO
  classification of the European Commission. Taken from the `ojd-daps-skills` and `esco-skill-extractor`
  Python packages. The Lightcast file in the first one is not used.
- Our own skills library (`src/lib/library`).
- all-MiniLM-L6-v2 (Apache 2.0) as the teacher, and word vectors from spaCy `en_core_web_lg` (MIT, vectors
  CC0) as the starting point.

No user data was used.

## Build it again

These are the scripts as they were run, in order. They expect the packages above unpacked under `pk/`, the
teacher under `minilm/` and a `blocklist.txt`. Python needs numpy, jax, optax, onnxruntime, tokenizers below
1.0, wordfreq and spacy.

```
npx tsx 0_library.ts && python 1_data.py && python 2_teacher.py && python 3_words.py
python 4_train.py 96 14000 3000 final && python 5_export.py && python 6_test.py
```

A new model needs a new file name (`meaning-v2.bin`), because browsers keep the old one for a year.
