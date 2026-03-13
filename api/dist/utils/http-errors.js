function normalizeField(path, fallback) {
    if (!Array.isArray(path) || !path.length)
        return fallback;
    return String(path.map((x) => String(x)).join('.')).trim() || fallback;
}
export function zodFieldErrors(error, fallbackField = 'request') {
    return error.issues.map((issue) => ({
        field: normalizeField(issue.path, fallbackField),
        message: String(issue.message || 'Invalid value'),
        code: String(issue.code || '')
    }));
}
export function zodValidationPayload(error, type = 'body') {
    const fallbackField = type === 'query' ? 'query' : 'request';
    const issues = zodFieldErrors(error, fallbackField);
    const first = issues[0];
    const prefix = type === 'query' ? 'Invalid query params' : 'Invalid request payload';
    const detailed = first ? `${first.field}: ${first.message}` : prefix;
    return {
        ok: false,
        error: detailed,
        errors: issues
    };
}
export function sendZodValidationError(res, error, type = 'body') {
    return res.status(400).json(zodValidationPayload(error, type));
}
export function sendBadRequest(res, message, field = 'request') {
    const text = String(message || 'Bad request');
    return res.status(400).json({
        ok: false,
        error: text,
        errors: [{ field, message: text }]
    });
}
