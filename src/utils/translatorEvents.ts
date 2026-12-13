export const OPEN_TRANSLATOR_EVENT = 'dataviews:open-translator';

export type OpenTranslatorDetail = { sql?: string; from?: string };

/** Opens the MCE → Data 360 translator from anywhere (hero, header, sandbox). */
export function openData360Translator(detail: OpenTranslatorDetail = {}): void {
  window.dispatchEvent(new CustomEvent<OpenTranslatorDetail>(OPEN_TRANSLATOR_EVENT, { detail }));
}
