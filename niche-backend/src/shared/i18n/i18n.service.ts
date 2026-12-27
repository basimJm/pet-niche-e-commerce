import { Global, Injectable, Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config.module.js';
import type { Language } from '../domain/language.js';
import type { MessageCatalog, MessageKey } from './message-keys.js';
import { ar } from './messages/ar.js';
import { en } from './messages/en.js';
import { currentLanguage } from './request-context.js';

export const CATALOGS: Record<Language, MessageCatalog> = { ar, en };

export function interpolate(
  template: string,
  params: Record<string, string | number> = {},
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

@Injectable()
export class I18nService {
  constructor(private readonly config: AppConfig) {}

  /** Language of the current request, falling back to the configured default. */
  get language(): Language {
    return currentLanguage() ?? this.config.get('DEFAULT_LANGUAGE');
  }

  t(
    key: MessageKey,
    params?: Record<string, string | number>,
    language: Language = this.language,
  ): string {
    return interpolate(CATALOGS[language][key], params);
  }
}

@Global()
@Module({ providers: [I18nService], exports: [I18nService] })
export class I18nModule {}
