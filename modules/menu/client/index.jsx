import React, { useState } from 'react';
import { API_PATHS, PAGE_PATHS } from '../../../platform/contracts/index.mjs';
import { useApi } from '../../../platform/client/hooks.jsx';
import { optionLabel, optionValue, safeUrl } from '../../../platform/client/http.mjs';
import { EmptyState, Icon, Link, LoadState, PageHeading } from '../../../platform/client/ui.jsx';
import coffee from '../assets/coffee-beans.webp';
import desserts from '../assets/desserts.webp';
import './menu.css';

const categoryPhotos = {
  coffee: { src: coffee, alt: 'Кофе, иллюстрация категории' },
  desserts: { src: desserts, alt: 'Десерты, иллюстрация категории' },
};

function MenuCardImage({ item }) {
  const image = safeUrl(item.image);
  const fallback = categoryPhotos[item.category];
  const source = image || fallback?.src;
  if (!source) return <div className="menu-card-placeholder"><Icon name="cup" size={40} /></div>;
  return <figure className="menu-card-image"><img src={source} alt={image ? item.name || 'Позиция меню' : fallback.alt} loading="lazy" />{!image && <figcaption>Иллюстрация категории</figcaption>}</figure>;
}

export function MenuPage() {
  const [category, setCategory] = useState('');
  const [availability, setAvailability] = useState('');
  const parameters = new URLSearchParams();
  if (category) parameters.set('category', category);
  if (availability) parameters.set('availability', availability);
  const state = useApi(API_PATHS.menu + (parameters.size ? `?${parameters}` : ''));
  const data = state.data;
  const items = data?.items || [];
  return <div className="menu-page"><div className="container"><PageHeading eyebrow="Для маленьких удовольствий" title="Кофе. Десерты. Пауза.">Выберите то, что дополнит вашу историю.</PageHeading><div className="menu-visual-strip"><img src={coffee} alt="Чашка кофе среди кофейных зёрен" width="1000" height="667" /><div><Icon name="cup" size={36} /><p>У каждого дня<br /><em>свой вкус.</em></p><span>Меню кофейни</span></div><img src={desserts} alt="Десерты в стеклянных стаканах" width="565" height="406" /></div>
      <section className="menu-content section"><div className="filter-bar"><div className="filter-chips" aria-label="Категория меню"><button className={!category ? 'is-selected' : ''} onClick={() => setCategory('')} aria-pressed={!category}>Всё меню</button>{(data?.categories || []).map(option => <button key={optionValue(option)} className={category === optionValue(option) ? 'is-selected' : ''} aria-pressed={category === optionValue(option)} onClick={() => setCategory(optionValue(option))}>{optionLabel(option)}</button>)}</div><label className="availability-filter">По наличию<select value={availability} onChange={event => setAvailability(event.target.value)}><option value="">Все варианты</option>{(data?.availabilityFilters || []).map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>)}</select></label></div>
        <LoadState loading={state.loading} error={state.error} retry={state.reload}>{items.length ? <div className="menu-grid">{items.map(item => <article className="menu-card" key={item.id}><MenuCardImage item={item} /><div className="menu-card-copy"><div className="item-tags">{item.vegan === true && <span><Icon name="leaf" size={13} />Веганское</span>}{item.lactoseFree === true && <span>Безлактозное</span>}{item.available === false && <span>Сейчас недоступно</span>}</div><h2>{item.name || 'Название уточняется'}</h2>{item.description && <p>{item.description}</p>}<p className="item-composition">{item.composition ? `Состав: ${item.composition}` : 'Состав пока не указан'}</p><strong className="item-price">{typeof item.priceRub === 'number' && Number.isFinite(item.priceRub) ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(item.priceRub) : 'Цена пока не указана'}</strong></div></article>)}</div> : <EmptyState icon="cup" title={category || availability ? 'В этом разделе пока нет позиций' : 'Меню пока не опубликовано'} action={<Link className="text-link" href={PAGE_PATHS.contacts}>Связаться с нами <Icon size={18} /></Link>}>{category || availability ? 'Попробуйте выбрать другую категорию или изменить условия фильтра.' : 'Ассортимент, состав и цены появятся здесь после уточнения.'}</EmptyState>}</LoadState>
      </section></div></div>;
}
