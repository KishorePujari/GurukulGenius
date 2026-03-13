import { env } from '../config.js';
const DEFAULT_RATE_LIMITS = {
    IN_APP: 500,
    PUSH: 300,
    SMS: 120,
    EMAIL: 100,
    WHATSAPP: 90,
    IVR: 40
};
const channelCounters = {
    IN_APP: { minuteKey: '', count: 0 },
    PUSH: { minuteKey: '', count: 0 },
    SMS: { minuteKey: '', count: 0 },
    EMAIL: { minuteKey: '', count: 0 },
    WHATSAPP: { minuteKey: '', count: 0 },
    IVR: { minuteKey: '', count: 0 }
};
function minuteBucket() {
    const d = new Date();
    return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}-${d.getUTCHours()}-${d.getUTCMinutes()}`;
}
export function canSendNow(channel) {
    const bucket = minuteBucket();
    const state = channelCounters[channel];
    if (state.minuteKey !== bucket) {
        state.minuteKey = bucket;
        state.count = 0;
    }
    if (state.count >= DEFAULT_RATE_LIMITS[channel])
        return false;
    state.count += 1;
    return true;
}
function mockProviderCode(channel) {
    return `MOCK_${channel}`;
}
function makeProviderMessageId(channel) {
    return `${channel}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}
function providerConfig(channel) {
    if (channel === 'SMS')
        return { code: 'SMS_HTTP', url: env.SMS_PROVIDER_URL, apiKey: env.SMS_PROVIDER_API_KEY };
    if (channel === 'EMAIL')
        return { code: 'EMAIL_HTTP', url: env.EMAIL_PROVIDER_URL, apiKey: env.EMAIL_PROVIDER_API_KEY };
    if (channel === 'WHATSAPP')
        return { code: 'WHATSAPP_HTTP', url: env.WHATSAPP_PROVIDER_URL, apiKey: env.WHATSAPP_PROVIDER_API_KEY };
    if (channel === 'PUSH')
        return { code: 'PUSH_HTTP', url: env.PUSH_PROVIDER_URL, apiKey: env.PUSH_PROVIDER_API_KEY };
    if (channel === 'IVR')
        return { code: 'IVR_HTTP', url: env.IVR_PROVIDER_URL, apiKey: env.IVR_PROVIDER_API_KEY };
    return { code: 'INAPP_INTERNAL', url: '', apiKey: '' };
}
async function sendViaHttpProvider(input) {
    const cfg = providerConfig(input.channel);
    if (!cfg.url) {
        return {
            ok: false,
            providerCode: cfg.code,
            finalStatus: 'FAILED',
            errorCode: 'PROVIDER_NOT_CONFIGURED',
            errorMessage: `Provider URL is not configured for ${input.channel}`
        };
    }
    try {
        const response = await fetch(cfg.url, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {})
            },
            body: JSON.stringify({
                notificationId: input.notificationId,
                institutionId: input.institutionId,
                channel: input.channel,
                recipient: input.recipient,
                title: input.title,
                body: input.body,
                payloadJson: input.payloadJson || {},
                priority: input.priority
            })
        });
        let payload = null;
        try {
            payload = await response.json();
        }
        catch {
            payload = null;
        }
        if (!response.ok || payload?.ok === false) {
            return {
                ok: false,
                providerCode: String(payload?.providerCode || cfg.code),
                finalStatus: 'FAILED',
                errorCode: String(payload?.errorCode || `HTTP_${response.status}`),
                errorMessage: String(payload?.errorMessage || response.statusText || 'Provider request failed')
            };
        }
        const finalStatus = String(payload?.finalStatus || (input.channel === 'IN_APP' || input.channel === 'PUSH' ? 'DELIVERED' : 'SENT'))
            .toUpperCase();
        const normalizedStatus = finalStatus === 'DELIVERED' || finalStatus === 'FAILED' ? finalStatus : 'SENT';
        return {
            ok: true,
            providerCode: String(payload?.providerCode || cfg.code),
            providerMessageId: String(payload?.providerMessageId || makeProviderMessageId(input.channel)),
            finalStatus: normalizedStatus
        };
    }
    catch (error) {
        return {
            ok: false,
            providerCode: cfg.code,
            finalStatus: 'FAILED',
            errorCode: 'NETWORK_ERROR',
            errorMessage: error instanceof Error ? error.message : 'Provider network error'
        };
    }
}
export async function sendViaProvider(input) {
    const modeRaw = String(env.NOTIF_PROVIDER_MODE || 'mock').toLowerCase();
    const mode = modeRaw === 'live' ? 'live' : modeRaw === 'hybrid' ? 'hybrid' : 'mock';
    const providerCode = mode === 'mock' ? mockProviderCode(input.channel) : providerConfig(input.channel).code;
    if (!canSendNow(input.channel)) {
        return {
            ok: false,
            providerCode,
            finalStatus: 'FAILED',
            errorCode: 'THROTTLED',
            errorMessage: `Channel ${input.channel} throttled for current minute`
        };
    }
    if ((input.channel === 'SMS' || input.channel === 'WHATSAPP' || input.channel === 'IVR') && !input.recipient.mobile) {
        return {
            ok: false,
            providerCode,
            finalStatus: 'FAILED',
            errorCode: 'MISSING_MOBILE',
            errorMessage: 'Mobile is required for this channel'
        };
    }
    if (input.channel === 'EMAIL' && !input.recipient.email) {
        return {
            ok: false,
            providerCode,
            finalStatus: 'FAILED',
            errorCode: 'MISSING_EMAIL',
            errorMessage: 'Email is required for email channel'
        };
    }
    if (mode === 'live' || mode === 'hybrid') {
        const live = await sendViaHttpProvider(input);
        if (live.ok || mode === 'live')
            return live;
    }
    const providerMessageId = makeProviderMessageId(input.channel);
    const finalStatus = input.channel === 'IN_APP' || input.channel === 'PUSH' ? 'DELIVERED' : 'SENT';
    return {
        ok: true,
        providerCode,
        providerMessageId,
        finalStatus
    };
}
