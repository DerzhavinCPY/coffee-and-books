import { HttpError } from './http.mjs';
import { domainToASCII } from 'node:url';

export function validateFields(input, rules) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Проверьте заполненные поля.');
  }
  const fields = {};
  const result = {};
  for (const [name, rule] of Object.entries(rules)) {
    try { result[name] = rule(input[name]); }
    catch (error) { fields[name] = error.message; }
  }
  if (Object.keys(fields).length) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Проверьте заполненные поля.', fields);
  }
  return result;
}

export function textField(label, maxLength) {
  return value => {
    if (typeof value !== 'string' || !value.trim()) throw new Error('Укажите ' + label + '.');
    const text = value.trim();
    if (text.length > maxLength) throw new Error('Допустимо не более ' + maxLength + ' символов.');
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)) throw new Error('Удалите управляющие символы.');
    return text;
  };
}

export const nameField = textField('имя', 120);
export const messageField = textField('текст', 5000);
export const contactField = textField('контакт для ответа', 200);

export function emailField(value) {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error('Укажите корректный email.');
  const email = value.trim();
  if (!email || email.length > 254 || /[\u0000-\u0020\u007f]/.test(email)) {
    throw new Error('Укажите корректный email длиной не более 254 символов.');
  }
  const parts = email.split('@');
  if (parts.length !== 2) throw new Error('Укажите один корректный email.');
  const [local, domain] = parts;
  if (/[\/\\?#:%[\]<>;,]/.test(domain)) throw new Error('Укажите корректный email.');
  const atom = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
  const asciiDomain = domainToASCII(domain).toLowerCase();
  const labels = asciiDomain.split('.');
  if (!local || local.length > 64 || !atom.test(local) || labels.length < 2 ||
      labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /^\d+$/.test(labels.at(-1)) || local.length + asciiDomain.length + 1 > 254) {
    throw new Error('Укажите корректный email.');
  }
  return local + '@' + asciiDomain;
}

export function phoneField(value) {
  const phone = textField('телефон', 40)(value);
  if (!/^\+?[\d ()-]+$/u.test(phone) || phone.replace(/\D/g, '').length < 7 ||
      phone.replace(/\D/g, '').length > 15) throw new Error('Проверьте номер телефона.');
  return phone;
}

export function dateField(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Укажите дату в формате ГГГГ-ММ-ДД.');
  }
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limits = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > limits[month - 1]) {
    throw new Error('Укажите существующую дату.');
  }
  return value;
}

export function timeField(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error('Укажите время в формате ЧЧ:ММ.');
  }
  return value;
}

export function guestsField(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('Укажите положительное целое число гостей.');
  return value;
}

export function monthField(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value.startsWith('0000')) {
    throw new HttpError(400, 'INVALID_MONTH', 'Укажите месяц в формате ГГГГ-ММ.');
  }
  return value;
}
