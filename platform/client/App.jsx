import React, { useEffect, useRef, useState } from 'react';
import { API_PATHS, PAGE_PATHS } from '../contracts/index.mjs';
import { HomePage } from '../../modules/home/client/index.jsx';
import { MenuPage } from '../../modules/menu/client/index.jsx';
import { BookingPage } from '../../modules/reservations/client/index.jsx';
import { EventsPage } from '../../modules/events/client/index.jsx';
import { ContactsPage, ContactSummary } from '../../modules/contacts/client/index.jsx';
import { Icon, Link, EmptyState } from './ui.jsx';
import { useApi } from './hooks.jsx';

const navigation = [
  [PAGE_PATHS.home, 'Главная'], [PAGE_PATHS.menu, 'Меню'],
  [PAGE_PATHS.events, 'События'], [PAGE_PATHS.contacts, 'Контакты'],
];

export default function App() {
  const [path, setPath] = useState(window.location.pathname.replace(/\/$/, '') || '/');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const site = useApi(API_PATHS.site);
  useEffect(() => {
    const change = () => { setPath(window.location.pathname.replace(/\/$/, '') || '/'); setMenuOpen(false); window.scrollTo(0, 0); };
    window.addEventListener('popstate', change);
    return () => window.removeEventListener('popstate', change);
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const dismiss = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [menuOpen]);
  useEffect(() => {
    const titles = { '/': 'Кофе и Книги', '/menu': 'Меню', '/booking': 'Бронирование', '/events': 'События', '/contacts': 'Контакты' };
    document.title = path === '/' ? 'Кофе и Книги — время для себя' : `${titles[path] || 'Страница не найдена'} — Кофе и Книги`;
    document.querySelector('main h1')?.focus({ preventScroll: true });
  }, [path]);
  let page;
  if (path === PAGE_PATHS.home) page = <HomePage site={site} />;
  else if (path === PAGE_PATHS.menu) page = <MenuPage />;
  else if (path === PAGE_PATHS.booking) page = <BookingPage />;
  else if (path === PAGE_PATHS.events) page = <EventsPage />;
  else if (path === PAGE_PATHS.contacts) page = <ContactsPage site={site} />;
  else page = <div className="container section"><EmptyState title="Эта страница не найдена" action={<Link className="button button-primary" href={PAGE_PATHS.home}>На главную <Icon /></Link>}>Вернёмся к кофе и хорошим книгам?</EmptyState></div>;
  return <>
    <a className="skip-link" href="#content">Перейти к содержимому</a>
    <div className="topline"><div className="container"><span>Кофе, книги и время для себя</span>{site.data?.contacts?.city && <span><Icon name="pin" size={13} />{site.data.contacts.city}</span>}</div></div>
    <header className="site-header"><div className="container header-inner">
      <Link href={PAGE_PATHS.home} className="brand" aria-label="Кофе и Книги — на главную"><span className="brand-symbol"><Icon name="book" size={31} /></span><span className="brand-title">Кофе <i>&</i> Книги<small>книжная кофейня</small></span></Link>
      <button ref={menuButton} className="menu-toggle" aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(value => !value)}><Icon name={menuOpen ? 'close' : 'menu'} /></button>
      <nav id="main-navigation" className={`main-navigation ${menuOpen ? 'is-open' : ''}`} aria-label="Основная навигация">{navigation.map(([href, label]) => <Link key={href} href={href} className={path === href ? 'is-active' : ''} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}<Link href={PAGE_PATHS.booking} className="button button-primary nav-booking"><Icon name="calendar" size={17} />Забронировать столик</Link></nav>
    </div></header>
    <main id="content">{page}</main>
    <footer className="site-footer"><div className="container footer-grid"><div><Link href="/" className="footer-brand">Кофе <i>&</i> Книги</Link><p>Место для тёплых встреч<br />и любимых историй.</p></div><div><h2>Загляните к нам</h2><ContactSummary contacts={site.data?.contacts} /></div><div className="footer-links"><h2>На страницах сайта</h2>{navigation.slice(1).map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}<Link href={PAGE_PATHS.booking}>Бронирование</Link></div></div><div className="container footer-bottom"><span>Кофе и Книги</span><span>Хорошая история начинается с чашки кофе.</span></div></footer>
  </>;
}
