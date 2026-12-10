# JobShield: Fake Job Posting Detector

Paste a job ad and get a scam risk score, the red flags found, and the words that made the model decide.

JobShield combines two checks:

1. **A machine learning model** (TF-IDF + logistic regression) trained on 17,580 real and fake job posts.
2. **Red-flag rules for Indian job scams** that the 2012–14 training data does not cover: upfront fees, WhatsApp or Telegram-only contact, Gmail recruiters, "like videos to earn" task scams, "no interview" offers, pressure tactics, and requests for Aadhaar, OTP or bank details.

The model runs fully in the browser (no server needed), and there is also a Flask REST API.

## Results

Tested on 3,516 posts the model never saw during training (20% stratified hold-out, duplicates removed first so no post leaks from train to test):

| Model | Precision | Recall | F1 | PR-AUC |
|---|---:|---:|---:|---:|
| Random guess (baseline) | 7.9% | 8.2% | 8.1% | 5.1% |
| Naive Bayes | 49.8% | 70.2% | 58.3% | 56.6% |
| Linear SVM | 92.4% | 85.4% | 88.8% | 93.6% |
| Logistic Regression, text only | 95.8% | 79.5% | 86.9% | 92.8% |
| **Logistic Regression, text + metadata (final)** | **97.2%** | **81.9%** | **88.9%** | **93.5%** |

- ROC-AUC 0.993. Only 4 false alarms among 3,345 real test posts; 140 of 171 fake posts caught.
- Only about 5% of posts are fake, so accuracy is misleading here. Precision, recall and PR-AUC are the right measures.
- Regularisation strength (C) and the decision threshold (0.74) were chosen with 5-fold cross validation on the training set only. The test set was used once.
- Logistic regression was picked over the SVM because it gives real probabilities and per-word explanations, and it is small enough to run in the browser.
- The red-flag rules fire on only 7 of the 17,014 real posts in the dataset.

## How it works

```
job post text ──► clean (links/emails/phones → tokens) ──► TF-IDF (1–2 word grams, 20k terms) ─┐
metadata: no logo, no screening questions, remote, no company profile, ...  ─────────────────────┼─► logistic regression ─► model probability ─┐
                                                                                                                                              ├─► final risk = 1 − (1 − p) × Π(1 − rule weight)
job post text ──► 8 regex rule groups (ml/rules.json) ──► red flags with evidence ───────────────────────────────────────────────────────────┘
```

Every word's contribution is `tf-idf value × model weight`, which is how the app shows "what pushed the model towards fake".

## Project structure

```
ml/features.py     shared text cleaning and metadata features
ml/train.py        trains, evaluates, compares models, exports the model
ml/rules.json      red-flag rules (used by both the API and the web app)
model/             trained model: model.joblib (Python), model.json (browser), metrics.json
api/app.py         Flask API + serves the web app
web/               the web app: index.html, model.js (browser inference), data files
tests/             API tests (pytest)
```

## Run it

```bash
pip install -r requirements.txt

# 1. (optional) retrain: download fake_job_postings.csv from Kaggle
#    "Real or Fake Job Posting Prediction" and put it in data/
python ml/train.py

# 2. start the app and API
python api/app.py          # open http://localhost:5000

# 3. run tests
python -m pytest -q
```

The `web/` folder also works on its own as a static site (Netlify, Vercel, GitHub Pages).

### API example

```bash
curl -X POST http://localhost:5000/api/predict \
  -H "Content-Type: application/json" \
  -d '{"text": "Work from home, earn Rs 2000 per day. Pay Rs 300 registration fee. WhatsApp 9876543210"}'
```

Returns `risk`, `verdict`, `model_probability`, `red_flags` (with the matched text) and the top words pushing towards fake or real.

## Limits

- It is a warning tool, not proof. Always check the company's own website and never pay to get a job.
- The dataset is from 2012–14 and mostly US jobs. Some strong model words are company names from that data, which is why the rule layer exists for modern Indian scams.
- Very short posts give less reliable scores.

## Dataset

EMSCAD (Employment Scam Aegean Dataset), University of the Aegean, published on Kaggle as "Real or Fake Job Posting Prediction". 17,880 posts, 866 fake; 17,580 after removing duplicates.
