import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { seedIfEmpty } from './seed';
import { ensureMachines, ensureV2, ensureV3 } from './migrations';
import { syncDerived } from './lib/derived';
import { ensureGuide, ensurePlanV3 } from './lib/hypertrophyPlan';
import { switchAthletic } from './lib/athleticPlan';
import { todayISO } from './lib/dates';
import { ensureExerciseReview } from './lib/exerciseReview';
import { receiveFirst, startSync } from './sync';

const PREVIEW = !!import.meta.env.VITE_PREVIEW;
if (!PREVIEW) registerSW({ immediate: true });

seedIfEmpty()
  .then(() => ensureV2())
  .then(() => ensureV3())
  .then(() => ensureMachines())
  .then(() => ensureGuide())
  .then(() => ensureExerciseReview())
  .then(() => ensurePlanV3())
  .then(() => switchAthletic(todayISO(), receiveFirst))
  .then(() => (PREVIEW ? import('./preview').then((m) => m.seedPreview()) : undefined))
  .then(() => syncDerived())
  .catch((e) => console.error('Seed fallito', e))
  .finally(() => {
    if (!PREVIEW) startSync();
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
  });
