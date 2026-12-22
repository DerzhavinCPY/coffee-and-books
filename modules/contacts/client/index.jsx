import React from 'react';
import { API_PATHS } from '../../../platform/contracts/index.mjs';
import { useSubmission } from '../../../platform/client/hooks.jsx';
import { safeUrl } from '../../../platform/client/http.mjs';
import { FormField, FormResult, Icon, LoadState, PageHeading } from '../../../platform/client/ui.jsx';
import './contacts.css';

function hoursLine(value) { return value?.open && value?.close ? `${value.open}–${value.close}` : 'Время не указано'; }

export function ContactSummary({ contacts, showHours = false }) {
  if (!contacts) return <p className="muted">Контактная информация загружается.</p>;
  return <div className="contact-summary">{(contacts.city || contacts.address) && <p><Icon name="pin" size={18} /><span>{[contacts.city, contacts.address].filter(Boolean).join(', ')}</span></p>}{contacts.phone && <p><Icon name="phone" size={18} /><a href={`tel:${contacts.phone.replace(/[^+\d]/g, '')}`}>{contacts.phone}</a></p>}{contacts.email && <p><Icon name="mail" size={18} /><a href={`mailto:${contacts.email}`}>{contacts.email}</a></p>}{showHours && <p><Icon name="clock" size={18} /><span>Пн–Пт: {hoursLine(contacts.hours?.weekdays)}<br />Сб–Вс: {hoursLine(contacts.hours?.weekend)}</span></p>}{contacts.socialLinks?.length > 0 && <div className="social-links">{contacts.socialLinks.map((social, i) => { const href = safeUrl(typeof social === 'string' ? social : social.url || social.href); const label = social.label || social.name || (href ? new URL(href, window.location.origin).hostname : 'Социальная сеть'); if (social.available === false) return <button key={social.id || i} type="button" onClick={() => window.alert('Временно недоступен')}>{label}<Icon size={14} /></button>; return href ? <a key={social.id || i} href={href} target="_blank" rel="noreferrer">{label}<Icon size={14} /></a> : null; })}</div>}</div>;
}

export function ContactsPage({ site }) {
  const submission = useSubmission();
  const contacts = site.data?.contacts;
  const mapUrl = safeUrl(contacts?.mapUrl);
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await submission.submit(API_PATHS.feedback, { name: values.get('name').trim(), contact: values.get('contact').trim(), message: values.get('message').trim() });
    if (result?.status === 'saved') form.reset();
  }
  const fields = submission.error?.fields || {};
  return <div className="container contacts-page"><PageHeading eyebrow="Будем рады встрече" title="Загляните на чашку кофе">Найдите время для хорошей книги и тёплого разговора.</PageHeading><LoadState loading={site.loading} error={site.error} retry={site.reload}><div className="contact-layout"><section className="contact-details"><p className="eyebrow">Кофе и Книги</p><h2>Мы на связи</h2><ContactSummary contacts={contacts} /><div className="opening-hours"><Icon name="clock" size={24} /><div><h3>Время для кофе</h3><dl><div><dt>Понедельник — пятница</dt><dd>{hoursLine(contacts?.hours?.weekdays)}</dd></div><div><dt>Суббота — воскресенье</dt><dd>{hoursLine(contacts?.hours?.weekend)}</dd></div></dl></div></div></section><div className="location-map">{mapUrl ? <iframe src={mapUrl} title="Расположение кофейни Кофе и Книги" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /> : <div className="map-placeholder"><div className="map-pin"><Icon name="pin" size={38} /></div><h3>{contacts?.city}</h3><p>{contacts?.address}</p><small>Точка на карте пока не опубликована.</small></div>}</div></div></LoadState>
      <section className="section contact-form-section"><div><p className="eyebrow">Напишите нам</p><h2>Есть вопрос?<br /><em>Начнём разговор.</em></h2><p>Оставьте сообщение и контакт для ответа.</p></div><form className="form-card" onSubmit={send}><div className="form-two-columns"><FormField label="Ваше имя" name="name" autoComplete="name" required maxLength={120} error={fields.name} /><FormField label="Телефон или электронная почта" name="contact" required maxLength={200} error={fields.contact} /></div><FormField label="Сообщение" error={fields.message}><textarea name="message" required rows={5} maxLength={5000} /></FormField><FormResult error={submission.error}>{submission.result?.status === 'saved' ? 'Ваше сообщение сохранено. Спасибо, что написали.' : null}</FormResult><button className="button button-primary" disabled={submission.pending}>{submission.pending ? 'Сохраняем…' : 'Отправить сообщение'}<Icon size={18} /></button></form></section></div>;
}
