/**
 * One domain's messages. Thai must have exactly the English keys, so a missing
 * translation is a type error, not a blank on screen.
 * Placeholders look like {name}; keep them identical in both languages.
 */
export function defineDict<E extends Record<string, string>>(d: { en: E; th: { [K in keyof E]: string } }) {
  return d;
}
