import React, { useEffect, useState } from 'react';
import { PAGE_PATHS } from '../../../platform/contracts/index.mjs';
import { Icon, Link, LoadState, SectionHeading } from '../../../platform/client/ui.jsx';
import { safeUrl } from '../../../platform/client/http.mjs';
import { ReviewsSection } from '../../reviews/client/index.jsx';
import { ContactSummary } from '../../contacts/client/index.jsx';
import coffee from '../assets/coffee-table.webp';
import books from '../assets/reading-books.webp';
import './home.css';

const slideTypes = [
  { label: 'Акции', title: 'Небольшие поводы для радости', empty: 'Акции пока не опубликованы.', href: PAGE_PATHS.menu, link: 'Посмотреть меню' },
  { label: 'Новинки меню', title: 'В поисках нового вкуса', empty: 'Новинки меню пока не опубликованы.', href: PAGE_PATHS.menu, link: 'Перейти в меню' },
  { label: 'События', title: 'Встречаемся между строк', empty: 'Подтверждённые даты ближайших событий пока не опубликованы.', href: PAGE_PATHS.events, link: 'Все события' },
];

function NewsSlider({ slides = [] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const actual = slides.length > 0;
  const count = actual ? slides.length : slideTypes.length;
  const current = actual ? slides[index % count] : slideTypes[index % count];
  useEffect(() => {
    if (!actual || count < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex(value => (value + 1) % count), 7000);
    return () => window.clearInterval(timer);
  }, [actual, count, paused]);
  return <section className="news-section section" aria-roledescription="карусель" aria-label="Новости кофейни" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)}>
    <div className="container"><SectionHeading eyebrow="На страницах кофейни" title="Всегда найдётся повод заглянуть" />
      <div className="news-panel"><div className="news-photo"><img src={books} alt="Раскрытые книги на деревянном столе" loading="lazy" width="1600" height="1066" /><span className="photo-note"><Icon name="book" />Откройте новую историю</span></div>
        <div className="news-copy"><div className="slider-tabs" aria-label="Выбор новости">{(actual ? slides : slideTypes).map((slide, i) => <button key={i} onClick={() => setIndex(i)} aria-pressed={i === index % count} className={i === index % count ? 'is-selected' : ''}>{slide.label || slide.type || `Новость ${i + 1}`}</button>)}</div>
          <div className="slide-content" aria-live={paused || !actual ? 'polite' : 'off'}><span className="slide-number">{String(index % count + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span><h3>{current.title}</h3><p>{actual ? current.description || current.text : current.empty}</p><Link className="text-link" href={safeUrl(current.href) || PAGE_PATHS.events}>{current.link || 'Подробнее'}<Icon size={18} /></Link></div>
          <div className="slider-controls"><button className="icon-button" onClick={() => setIndex(value => (value + count - 1) % count)} aria-label="Предыдущая новость"><Icon name="chevron" className="turn-back" /></button><button className="icon-button" onClick={() => setIndex(value => (value + 1) % count)} aria-label="Следующая новость"><Icon name="chevron" /></button>{actual && count > 1 && <button className="slider-pause" onClick={() => setPaused(value => !value)}>{paused ? 'Продолжить показ' : 'Остановить показ'}</button>}</div>
        </div></div>
    </div>
  </section>;
}

export function HomePage({ site }) {
  return <>
    <section className="home-hero"><div className="container hero-grid"><div className="hero-copy"><p className="eyebrow"><span className="short-rule" /> Книжная кофейня</p><h1 tabIndex="-1">Хорошие книги.<br /><em>Тёплый кофе.</em><br />Ваше время.</h1><p className="hero-description">Уютное место, где можно замедлиться, открыть любимую книгу и насладиться чашкой кофе.</p><div className="hero-actions"><Link className="button button-primary" href={PAGE_PATHS.menu}>Посмотреть меню <Icon /></Link><Link className="button button-outline" href={PAGE_PATHS.booking}>Забронировать столик</Link></div><div className="hero-footnote"><Icon name="book" size={18} /><span>Для тех, кто любит читать<br />и ценит маленькие паузы.</span></div></div><div className="hero-visual"><img src={coffee} alt="Чашка кофе с узором на пенке на деревянном столе" width="1500" height="1001" fetchPriority="high" /><div className="hero-caption"><span>Кофе и Книги</span><i>Вкус хорошей истории</i></div><span className="hero-side-label">Начните с любимой страницы</span></div></div></section>
    <div className="home-ribbon"><div className="container"><span><Icon name="cup" />Кофе с настроением</span><span><Icon name="book" />Книги для вдохновения</span><span><Icon name="calendar" />Встречи и разговоры</span></div></div>
    <section className="section concept-section"><div className="container concept-grid"><div><p className="eyebrow">Между страницами и глотками</p><h2>Побудьте<br /><em>в своей истории.</em></h2></div><div className="concept-text"><LoadState loading={site.loading} error={site.error} retry={site.reload}>{(site.data?.description || []).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</LoadState><Link className="text-link" href={PAGE_PATHS.contacts}>Как нас найти <Icon size={18} /></Link></div></div></section>
    <NewsSlider slides={site.data?.slides || []} />
    <ReviewsSection />
    <section className="visit-section"><div className="container visit-grid"><div><p className="eyebrow">До встречи за чашкой кофе</p><h2>Ваша следующая<br /><em>любимая остановка.</em></h2><p>Загляните с книгой, приходите на встречу или просто сделайте паузу.</p><Link className="button button-light" href={PAGE_PATHS.contacts}>Контакты <Icon /></Link></div><div className="visit-contacts"><ContactSummary contacts={site.data?.contacts} showHours /></div></div></section>
  </>;
}
