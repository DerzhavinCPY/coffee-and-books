import test from 'node:test';
import assert from 'node:assert/strict';
import { getMenu } from '../../server/index.mjs';

test('меню содержит проверенные цены и составы', () => {
  const data = getMenu();
  assert.equal(data.items.length, 9);
  const espresso = data.items.find(item => item.id === 'espresso');
  assert.equal(espresso.priceRub, 179);
  assert.match(espresso.composition, /арабика/i);
  assert.ok(data.items.every(item => Number.isFinite(item.priceRub) && item.composition && item.available === null));
});

test('категория и признаки фильтруются совместно без выдуманного наличия', () => {
  assert.equal(getMenu(new URLSearchParams({ category: 'coffee' })).items.length, 5);
  assert.equal(getMenu(new URLSearchParams({ category: 'desserts' })).items.length, 4);
  const vegan = getMenu(new URLSearchParams({ availability: 'vegan' })).items;
  assert.deepEqual(vegan.map(item => item.id), ['espresso', 'americano']);
  assert.ok(vegan.every(item => item.vegan === true));
  assert.equal(getMenu(new URLSearchParams({ category: 'desserts', availability: 'vegan' })).items.length, 0);
  assert.throws(() => getMenu(new URLSearchParams({ availability: 'unknown' })), error => error.status === 400);
});
