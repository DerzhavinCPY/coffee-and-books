import React from 'react';
import { API_PATHS } from '../../../platform/contracts/index.mjs';
import { useApi, useSubmission } from '../../../platform/client/hooks.jsx';
import { EmptyState, FormField, FormResult, Icon, LoadState, SectionHeading } from '../../../platform/client/ui.jsx';
import './reviews.css';

export function ReviewsSection() {
  const reviews = useApi(API_PATHS.reviews);
  const submission = useSubmission();
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await submission.submit(API_PATHS.reviews, { name: values.get('name').trim(), text: values.get('text').trim() });
    if (result?.status === 'saved') { form.reset(); reviews.reload(); }
  }
  const fields = submission.error?.fields || {};
  return <section className="section reviews-section"><div className="container"><SectionHeading eyebrow="Истории наших гостей" title="За что нас любят" /><LoadState loading={reviews.loading} error={reviews.error} retry={reviews.reload}>{reviews.data?.items?.length ? <div className="reviews-grid">{reviews.data.items.map((review, i) => <article className="review-card" key={review.id || i}><span className="quote-mark" aria-hidden="true">“</span><blockquote>{review.text}</blockquote><div className="review-person"><span className="review-avatar" aria-hidden="true">{review.name?.slice(0, 1)}</span><span>{review.name}</span></div></article>)}</div> : <EmptyState title="Здесь пока нет отзывов">Поделитесь впечатлениями о кофейне.</EmptyState>}</LoadState>
      <div className="review-form-layout"><div><p className="eyebrow">Ваша история тоже важна</p><h3>Как прошла<br />ваша встреча с нами?</h3><p>Оставьте несколько слов о своём впечатлении.</p></div><form onSubmit={send} className="review-form"><FormField label="Ваше имя" name="name" autoComplete="name" required maxLength={120} error={fields.name} /><FormField label="Ваш отзыв" error={fields.text}><textarea name="text" required rows={4} maxLength={5000} /></FormField><FormResult error={submission.error}>{submission.result?.status === 'saved' ? 'Спасибо! Ваш отзыв сохранён.' : null}</FormResult><button className="button button-primary" disabled={submission.pending}>{submission.pending ? 'Сохраняем…' : 'Оставить отзыв'}<Icon size={18} /></button></form></div>
    </div></section>;
}
