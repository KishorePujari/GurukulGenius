import { env } from '../config.js';
import {sendFirebase} from './firebase-push.js';

export type ChannelType = 'IN_APP' | 'PUSH' | 'SMS' | 'EMAIL' | 'WHATSAPP' | 'IVR';

export type ProviderSendInput = {
  channel: ChannelType;
  notificationId: string;
  institutionId: string;
  recipient: {
    profileId: string;
    mobile?: string | null;
    email?: string | null;
    displayName?: string;
    deviceTokens?: string[];
  };
  title: string;
  body: string;
  payloadJson?: Record<string, unknown>;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
};

export type ProviderSendResult = {
  ok: boolean;
  providerCode: string;
  providerMessageId?: string;
  finalStatus: 'SENT' | 'DELIVERED' | 'FAILED';
  errorCode?: string;
  errorMessage?: string;
};

const DEFAULT_RATE_LIMITS: Record<ChannelType, number> = {
  IN_APP: 500,
  PUSH: 300,
  SMS: 120,
  EMAIL: 100,
  WHATSAPP: 90,
  IVR: 40
};

const channelCounters: Record<ChannelType, { minuteKey: string; count: number }> = {
  IN_APP: { minuteKey: '', count: 0 },
  PUSH: { minuteKey: '', count: 0 },
  SMS: { minuteKey: '', count: 0 },
  EMAIL: { minuteKey: '', count: 0 },
  WHATSAPP: { minuteKey: '', count: 0 },
  IVR: { minuteKey: '', count: 0 }
};

function minuteBucket(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}-${d.getUTCHours()}-${d.getUTCMinutes()}`;
}

export function canSendNow(channel: ChannelType): boolean {
  const bucket = minuteBucket();
  const state = channelCounters[channel];
  if (state.minuteKey !== bucket) {
    state.minuteKey = bucket;
    state.count = 0;
  }
  if (state.count >= DEFAULT_RATE_LIMITS[channel]) return false;
  state.count += 1;
  return true;
}

function mockProviderCode(channel: ChannelType): string {
  return `MOCK_${channel}`;
}

function makeProviderMessageId(channel: ChannelType): string {
  return `${channel}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}

function providerConfig(channel: ChannelType): { code: string; url: string; apiKey: string } {
  if (channel === 'SMS') return { code: 'SMS_HTTP', url: env.SMS_PROVIDER_URL, apiKey: env.SMS_PROVIDER_API_KEY };
  if (channel === 'EMAIL') return { code: 'EMAIL_HTTP', url: env.EMAIL_PROVIDER_URL, apiKey: env.EMAIL_PROVIDER_API_KEY };
  if (channel === 'PUSH') return { code: 'PUSH_HTTP', url: env.PUSH_PROVIDER_URL, apiKey: env.PUSH_PROVIDER_API_KEY };
  if (channel === 'IVR') return { code: 'IVR_HTTP', url: env.IVR_PROVIDER_URL, apiKey: env.IVR_PROVIDER_API_KEY };
  return { code: 'INAPP_INTERNAL', url: '', apiKey: '' };
}

async function sendViaHttpProvider(input: ProviderSendInput): Promise<ProviderSendResult> {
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

    let payload: any = null;
    try {
      payload = await response.json();
    } catch {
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
  } catch (error) {
    return {
      ok: false,
      providerCode: cfg.code,
      finalStatus: 'FAILED',
      errorCode: 'NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : 'Provider network error'
    };
  }
}

export async function sendViaProvider(input: ProviderSendInput): Promise<ProviderSendResult> {
  if (input.channel==='WHATSAPP') return {
    ok:false,providerCode:'DISABLED',finalStatus:'FAILED',errorCode:'CHANNEL_DISABLED'
  };
  const modeRaw = String(env.NOTIF_PROVIDER_MODE || 'mock').toLowerCase();
  const mode: 'mock' | 'live' | 'hybrid' = modeRaw === 'live' ? 'live' : modeRaw === 'hybrid' ? 'hybrid' : 'mock';
  const providerCode = mode === 'mock' ? mockProviderCode(input.channel) : providerConfig(input.channel).code;

  if (input.channel==='PUSH' && env.FIREBASE_PUSH) return sendFirebase(input);
  if (input.channel==='IN_APP') return {ok:true,providerCode:'INAPP_INTERNAL',finalStatus:'DELIVERED'};
  if (!canSendNow(input.channel)) {
    return {
      ok: false,
      providerCode,
      finalStatus: 'FAILED',
      errorCode: 'THROTTLED',
      errorMessage: `Channel ${input.channel} throttled for current minute`
    };
  }

  if ((input.channel === 'SMS' || input.channel === 'IVR') && !input.recipient.mobile) {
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
    if (live.ok || mode === 'live' || input.channel==='PUSH') return live;
  }

  const providerMessageId = makeProviderMessageId(input.channel);
  const finalStatus = input.channel === 'PUSH' ? 'DELIVERED' : 'SENT';

  return {
    ok: true,
    providerCode,
    providerMessageId,
    finalStatus
  };
}
