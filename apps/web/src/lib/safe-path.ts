/**
 * Page de retour (`?suite=`) acceptée seulement si c'est un chemin interne au site.
 * Refuse `//site` et `/\site` (que les navigateurs lisent comme une autre adresse),
 * ainsi que les caractères invisibles qui pourraient déguiser l'un des deux.
 */
export function safeNext(value: string | string[] | undefined, fallback: string): string {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !/^\/(?![/\\])/.test(next)) return fallback;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: on cherche justement à les refuser
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  return next;
}
