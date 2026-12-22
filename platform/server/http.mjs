export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(payload));
}

export async function readJson(request, maxBytes = 65536) {
  const contentType = request.headers['content-type']?.split(';')[0].trim();
  if (contentType !== 'application/json') {
    throw new HttpError(400, 'INVALID_CONTENT_TYPE', 'Передайте данные в формате JSON.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maxBytes) {
      request.resume();
      throw new HttpError(413, 'BODY_TOO_LARGE', 'Размер запроса превышает допустимый.');
    }
    chunks.push(chunk);
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    const value = JSON.parse(text);
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Не удалось прочитать объект JSON.');
  }
}

export function sendError(response, error) {
  const known = error instanceof HttpError;
  const details = {
    code: known ? error.code : 'INTERNAL_ERROR',
    message: known ? error.message : 'Не удалось обработать запрос.',
  };
  if (known && error.fields) details.fields = error.fields;
  sendJson(response, known ? error.status : 500, { error: details });
}
