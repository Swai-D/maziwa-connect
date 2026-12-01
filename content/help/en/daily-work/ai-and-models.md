---
title: AI and models
summary: What decides scores and eligibility, its settings, and how it was tested.
keywords: ai, model, score, scorecard, insurance, accuracy, auc, benchmark, parameters
order: 3
---
## What this page is for

It shows exactly what sits behind the credit-readiness score and the insurance eligibility check, so you can explain and defend them.

## Today: rules, not a trained model

The score and the insurance result come from plain rules with fixed settings. You can read every setting on the page. A bank or insurer can question them and the settings can be changed in one place.

## The machine-learning test

We trained a real model on African loan data to learn what works. The honest result is modest, about 0.60 AUC (0.5 is a coin flip). A much higher number appears when the data includes things recorded after the loan outcome, so we do not trust it.

> Use the honest numbers when you present. Showing that you checked, and found where a model would cheat, builds more trust than a high score.

## The playground

Move the sliders to change the forecast memory, how sharp a drop must be before a warning, the scorecard weights, or how many loans to flag. Results update next to the standard settings, so you can show how each choice changes the outcome. Nothing is saved.

## Where AI goes next

The milk forecast and the early warnings are live. They learn from the deliveries the platform already records, and the page shows how each one tested. Models trained on loan repayments and insurance claims wait for real outcome data.
