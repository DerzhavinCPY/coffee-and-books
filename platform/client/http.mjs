export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields && typeof fields === 'object' ? fields : {};
  }
}

export async function request(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Не удалось связаться с кофейней. Проверьте соединение и попробуйте ещё раз.');
  }
  let payload;
  try { payload = await response.json(); }
  catch { throw new ApiError('Не удалось прочитать ответ. Попробуйте ещё раз немного позже.', response.status); }
  if (!response.ok || payload?.error) {
    throw new ApiError(payload?.error?.message || 'Не удалось выполнить запрос. Попробуйте ещё раз.', response.status, payload?.error?.fields);
  }
  if (!payload || !Object.hasOwn(payload, 'data')) throw new ApiError('Получен неполный ответ. Попробуйте ещё раз.', response.status);
  return payload;
}

export function safeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function optionValue(option) {
  return typeof option === 'string' ? option : String(option?.value ?? option?.id ?? '');
}

export function optionLabel(option) {
  return typeof option === 'string' ? option : String(option?.label ?? option?.name ?? optionValue(option));
}
