import test from 'node:test';
import assert from 'node:assert/strict';
import { getMenu } from '../../server/index.mjs';

test('меню содержит проверенные цены и составы', () => {
  const data = getMenu();
  assert.equal(data.items.length, 10);
  const espresso = data.items.find(item => item.id === 'espresso');
  assert.equal(espresso.priceRub, 179);
  assert.match(espresso.composition, /арабика/i);
  assert.ok(data.items.every(item => Number.isFinite(item.priceRub) && item.composition && item.available === null));
});

test('категория и признаки фильтруются совместно без выдуманного наличия', () => {
  assert.equal(getMenu(new URLSearchParams({ category: 'coffee' })).items.length, 5);
  assert.equal(getMenu(new URLSearchParams({ category: 'desserts' })).items.length, 5);
  const vegan = getMenu(new URLSearchParams({ availability: 'vegan' })).items;
  assert.deepEqual(vegan.map(item => item.id), ['espresso', 'americano', 'mango-chia']);
  assert.ok(vegan.every(item => item.vegan === true));
  assert.equal(getMenu(new URLSearchParams({ category: 'desserts', availability: 'vegan' })).items.length, 1);
  assert.throws(() => getMenu(new URLSearchParams({ availability: 'unknown' })), error => error.status === 400);
});

test('растительный десерт сохраняет опубликованный состав, цену и источник', () => {
  const item = getMenu(new URLSearchParams({ category: 'desserts', availability: 'vegan' })).items[0];
  assert.equal(item.id, 'mango-chia');
  assert.equal(item.priceRub, 340);
  assert.equal(item.description, 'Порция 173 г.');
  assert.equal(item.composition, 'Семена чиа, кокосовое молоко, манго, клубника.');
  assert.equal(item.source.url, 'https://royal-rolls.com/product/mango-chia/');
  assert.equal(item.lactoseFree, true);
  assert.equal(getMenu().items.find(item => item.id === 'chia-mango').vegan, false);
});
