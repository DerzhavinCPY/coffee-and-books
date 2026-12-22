import { API_PATHS } from '../contracts/index.mjs';
import { HttpError, readJson, sendError, sendJson } from './http.mjs';
import { serveStatic } from './static.mjs';
import { getSite } from '../../modules/home/server/index.mjs';
import { getMenu } from '../../modules/menu/server/index.mjs';
import { getReviews, createReview } from '../../modules/reviews/server/index.mjs';
import { getEvents, registerForEvent } from '../../modules/events/server/index.mjs';
import { getCalendar, createBooking } from '../../modules/reservations/server/index.mjs';
import { createFeedback } from '../../modules/contacts/server/index.mjs';

export function createRequestHandler({ storage, staticDir }) {
  return async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const route = request.method + ' ' + url.pathname;
      let data;
      let status = 200;
      let meta = {};
      if (route === 'GET ' + API_PATHS.health) {
        data = { server: 'ok', database: await storage.check() };
      } else if (route === 'GET ' + API_PATHS.site) {
        data = getSite();
      } else if (route === 'GET ' + API_PATHS.menu) {
        data = getMenu(url.searchParams);
      } else if (route === 'GET ' + API_PATHS.reviews) {
        data = await getReviews(storage);
      } else if (route === 'POST ' + API_PATHS.reviews) {
        data = await createReview(await readJson(request), storage);
        status = 201;
      } else if (route === 'GET ' + API_PATHS.events) {
        data = getEvents();
      } else if (request.method === 'POST' && /^\/api\/events\/[^/]+\/registrations$/.test(url.pathname)) {
        let eventId;
        try { eventId = decodeURIComponent(url.pathname.split('/')[3]); }
        catch { throw new HttpError(400, 'INVALID_EVENT_ID', 'Некорректный идентификатор мероприятия.'); }
        data = await registerForEvent(eventId, await readJson(request), storage);
        status = 201;
      } else if (route === 'GET ' + API_PATHS.calendar) {
        data = getCalendar(url.searchParams.get('month'));
      } else if (route === 'POST ' + API_PATHS.bookings) {
        const result = await createBooking(await readJson(request), storage);
        data = result.data;
        meta = result.meta;
        status = 201;
      } else if (route === 'POST ' + API_PATHS.feedback) {
        data = await createFeedback(await readJson(request), storage);
        status = 201;
      } else {
        if (!url.pathname.startsWith('/api/') && url.pathname !== '/api' &&
            await serveStatic(request, response, url.pathname, staticDir)) return;
        throw new HttpError(404, 'NOT_FOUND', 'Страница или операция не найдена.');
      }
      sendJson(response, status, { data, meta: { storage: storage.state, ...meta } });
    } catch (error) {
      if (!response.headersSent) sendError(response, error);
      else response.end();
    }
  };
}
