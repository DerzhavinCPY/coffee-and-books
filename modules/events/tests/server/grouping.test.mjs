import test from 'node:test';
import assert from 'node:assert/strict';
import sourceEvents from '../../data/events.json' with { type: 'json' };
import { EVENT_TIME_ZONE, eventCalendarDate, groupEvents, getEvents } from '../../server/index.mjs';

test('календарный день отделяет прошлое от текущих и будущих событий без перестановки записей', () => {
  const records = [
    { id: 'next-year', date: '2027-01-01', photos: [] },
    { id: 'last-year', date: '2025-12-31', photos: [] },
    { id: 'today', date: '2026-12-22', time: '00:01', photos: [] },
    { id: 'tomorrow', date: '2026-12-23', photos: [] },
    { id: 'yesterday', date: '2026-12-21', photos: [] },
  ];
  const grouped = groupEvents(records, '2026-12-22');
  assert.deepEqual(grouped.upcoming.map(event => event.id), ['next-year', 'today', 'tomorrow']);
  assert.deepEqual(grouped.past.map(event => event.id), ['last-year', 'yesterday']);
  assert.deepEqual(grouped.undated, []);
});

test('неизвестная, неполная или невозможная дата остаётся недатированной', () => {
  const dates = [
    null, undefined, '', '18 октября', '10-18', '2026-2-03', '2026-02-29',
    '2026-04-31', '2026-13-01', '2026-00-01', '2026-12-00', '0000-01-01',
    '2026-12-22T00:00:00Z', 20261222,
  ];
  const records = dates.map((date, index) => ({ id: String(index), date, photos: [] }));
  const grouped = groupEvents(records, '2026-12-22');
  assert.equal(grouped.undated.length, dates.length);
  assert.ok(grouped.undated.every(event => event.date === null));
  assert.deepEqual(grouped.upcoming, []);
  assert.deepEqual(grouped.past, []);
  assert.deepEqual(records.map(event => event.date), dates);
});

test('существующая високосная дата учитывается, а 29 февраля невисокосного века не назначается', () => {
  const grouped = groupEvents([
    { id: 'leap-year', date: '2028-02-29' },
    { id: 'leap-century', date: '2000-02-29' },
    { id: 'ordinary-century', date: '1900-02-29' },
  ], '2028-03-01');
  assert.deepEqual(grouped.past.map(event => event.id), ['leap-year', 'leap-century']);
  assert.deepEqual(grouped.undated.map(event => event.id), ['ordinary-century']);
});

test('архив сохраняет заданные фотографии и поля события, не меняя исходные данные', () => {
  const record = {
    id: 'archive', type: 'workshop', title: 'Встреча', description: 'Описание встречи',
    date: '2026-12-01', time: '18:00', venue: 'Зал', registrationOpen: false,
    photos: [{ url: '/events/report-1.webp', alt: 'Участники встречи' }, '/events/report-2.webp'],
  };
  Object.freeze(record.photos[0]);
  Object.freeze(record.photos);
  Object.freeze(record);
  const records = Object.freeze([record]);
  const archived = groupEvents(records, '2026-12-22').past[0];
  assert.deepEqual(archived, record);
  assert.notStrictEqual(archived, record);
  assert.notStrictEqual(archived.photos, record.photos);
  archived.photos[0].alt = 'Другая подпись';
  archived.photos.push('/events/report-3.webp');
  assert.equal(record.photos[0].alt, 'Участники встречи');
  assert.equal(record.photos.length, 2);
});

test('при отсутствии фотоотчёта фотографии не появляются ни в одной группе', () => {
  const grouped = groupEvents([
    { id: 'past', date: '2026-12-01' },
    { id: 'today', date: '2026-12-22', photos: null },
    { id: 'future', date: '2026-12-23', photos: [] },
    { id: 'unknown', date: null, photos: 'неизвестно' },
  ], '2026-12-22');
  for (const event of Object.values(grouped).flat()) assert.deepEqual(event.photos, []);
});

test('чистая группировка требует явно заданный существующий опорный день', () => {
  for (const reference of [undefined, null, '', '2026-02-29', '2026-12-22T00:00:00Z']) {
    assert.throws(() => groupEvents([], reference));
  }
  assert.deepEqual(groupEvents([], '2026-12-22'), { upcoming: [], past: [], undated: [] });
});

test('день Калуги определяется по Europe/Moscow на границах суток и года', () => {
  assert.equal(EVENT_TIME_ZONE, 'Europe/Moscow');
  assert.equal(eventCalendarDate(new Date('2026-12-22T20:30:00Z')), '2026-12-22');
  assert.equal(eventCalendarDate(new Date('2026-12-22T20:59:59.999Z')), '2026-12-22');
  assert.equal(eventCalendarDate(new Date('2026-12-22T21:00:00Z')), '2026-12-23');
  assert.equal(eventCalendarDate(new Date('2026-12-31T21:00:00Z')), '2027-01-01');
  assert.throws(() => eventCalendarDate(new Date('invalid')), TypeError);
  assert.throws(() => eventCalendarDate('2026-12-22'), TypeError);
});

test('согласованная программа разделяет три будущих события и архив с фотоиллюстрацией', () => {
  const grouped = groupEvents(sourceEvents, '2026-12-22');
  assert.deepEqual(grouped.upcoming.map(event => [event.id, event.type, event.date, event.time]), [
    ['author-evening-2026-12-24', 'author-meeting', '2026-12-24', '17:00'],
    ['book-club-2026-12-25', 'book-club', '2026-12-25', '17:00'],
    ['bookmark-workshop-2026-12-26', 'workshop', '2026-12-26', '14:00'],
  ]);
  assert.ok(grouped.upcoming.every(event => event.registrationOpen && event.photos.length === 0));
  assert.deepEqual(grouped.undated, []);
  assert.equal(grouped.past.length, 1);
  assert.equal(grouped.past[0].id, 'readers-meeting-2026-12-19');
  assert.equal(grouped.past[0].registrationOpen, false);
  assert.deepEqual(grouped.past[0].photos, [{
    asset: 'literary-meeting', alt: 'Книжная встреча', caption: 'Фотоиллюстрация',
  }]);
  grouped.upcoming[0].description = 'Изменённый текст';
  grouped.past[0].photos[0].caption = 'Изменённая подпись';
  const actual = Object.values(getEvents()).flat();
  assert.equal(actual.length, 4);
  for (const original of sourceEvents) {
    assert.deepEqual(actual.find(event => event.id === original.id), original);
  }
});
