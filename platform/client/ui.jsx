import React, { useId } from 'react';

export function Icon({ name = 'arrow', size = 20, ...props }) {
  const paths = {
    arrow: <><path d="M4 12h15M13 5l7 7-7 7" /></>,
    book: <><path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z" /><path d="M12 5v15" /></>,
    cup: <><path d="M4 8h13v6a6.5 6.5 0 0 1-13 0Z" /><path d="M17 9h2a3 3 0 0 1 0 6h-2M3 22h15M7 2v2m6-2v2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6M3 11h18m-12 5h1m4 0h1" /></>,
    pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></>,
    phone: <path d="M7 3H4a1 1 0 0 0-1 1c0 9 8 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2c-4-1-6-3-7-7l2-2Z" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 6 8 6 8-6" /></>,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
    chevron: <path d="m9 5 7 7-7 7" />,
    leaf: <><path d="M20 3C10 2 3 6 4 14c1 7 14 7 16-11Z" /><path d="M3 22 15 10" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.arrow}</svg>;
}

export function Link({ href, children, onClick, ...props }) {
  return <a href={href} {...props} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target || !href?.startsWith('/') || href.startsWith('//')) return;
    event.preventDefault();
    if (window.location.pathname !== href) {
      window.history.pushState({}, '', href);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }}>{children}</a>;
}

export function SectionHeading({ eyebrow, title, children, action }) {
  return <div className="section-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{children && <div className="section-intro">{children}</div>}</div>{action}</div>;
}

export function PageHeading({ eyebrow, title, children }) {
  return <header className="page-heading"><p className="eyebrow">{eyebrow}</p><h1 tabIndex="-1">{title}</h1>{children && <p className="page-lead">{children}</p>}</header>;
}

export function EmptyState({ icon = 'book', title, children, action }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name={icon} size={30} /></span><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}

export function LoadState({ loading, error, retry, children }) {
  if (loading) return <div className="loading-state" role="status"><span className="loading-dot" />Загружаем…</div>;
  if (error) return <div className="error-state" role="alert"><p>{error.message}</p>{retry && <button className="button button-outline button-small" type="button" onClick={retry}>Попробовать ещё раз</button>}</div>;
  return children;
}

export function FormField({ label, error, children, className = '', ...props }) {
  const generated = useId();
  const id = props.id || generated;
  const describedBy = error ? `${id}-error` : undefined;
  const field = children ? React.cloneElement(children, { id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy }) : <input {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} />;
  return <div className={`form-field ${className}`}><label htmlFor={id}>{label}</label>{field}{error && <span className="field-error" id={describedBy}>{String(error)}</span>}</div>;
}

export function FormResult({ error, children, tone = 'success' }) {
  if (error) return <div className="form-result is-error" role="alert">{error.message}</div>;
  return children ? <div className={`form-result ${tone === 'warning' ? 'is-warning' : 'is-success'}`} role="status">{children}</div> : null;
}
