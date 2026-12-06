import { z } from 'zod';
import type { UptimeSettingsDto } from '@server-manager/shared';
import { config } from '../../config.js';
import { getSetting, setSetting } from '../settings/settings.repository.js';

const SETTINGS_KEY = 'uptime';

function isHttpUrlOrEmpty(value: string): boolean {
  if (value === '') return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const uptimeSettingsSchema = z
  .object({
    enabled: z.boolean(),
    intervalSeconds: z.number().int().min(30).max(86_400),
    endpoint: z
      .string()
      .trim()
      .max(2048)
      .refine(isHttpUrlOrEmpty, 'Uptime endpoint must be an http(s) URL or empty'),
    timeoutMs: z.number().int().min(1_000).max(60_000),
  })
  .strict();

export const defaultUptimeSettings: UptimeSettingsDto = {
  enabled: config.uptime.enabled,
  intervalSeconds: config.uptime.intervalSeconds,
  endpoint: config.uptime.endpoint,
  timeoutMs: config.uptime.timeoutMs,
};

export async function loadUptimeSettings(): Promise<UptimeSettingsDto> {
  const stored = await getSetting<Partial<UptimeSettingsDto>>(SETTINGS_KEY);
  const parsed = uptimeSettingsSchema.safeParse({
    ...defaultUptimeSettings,
    ...(stored ?? {}),
  });
  return parsed.success ? parsed.data : defaultUptimeSettings;
}

export async function saveUptimeSettings(settings: UptimeSettingsDto): Promise<UptimeSettingsDto> {
  const parsed = uptimeSettingsSchema.parse(settings);
  await setSetting(SETTINGS_KEY, parsed);
  return parsed;
}
