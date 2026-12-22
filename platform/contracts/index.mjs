export const PAGE_PATHS = Object.freeze({ home: '/', menu: '/menu', booking: '/booking', events: '/events', contacts: '/contacts' });
export const API_PATHS = Object.freeze({ health: '/api/health', site: '/api/site', menu: '/api/menu', reviews: '/api/reviews', events: '/api/events', calendar: '/api/bookings/calendar', bookings: '/api/bookings', feedback: '/api/feedback' });
export const CONFIRMATION_STATES = Object.freeze(['not_configured', 'pending', 'sent', 'failed']);
export function registrationPath(eventId) { return API_PATHS.events + '/' + encodeURIComponent(eventId) + '/registrations'; }
