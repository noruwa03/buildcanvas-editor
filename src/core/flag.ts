/**
 * Read an on/off option that may arrive as an HTML attribute. Attributes are text, so on the web component
 * `downloads="false"` reaches the editor as the string "false", which must switch a default-on option off.
 * A real boolean passes through, and an unset option takes `otherwise`. An empty attribute (`downloads`) means on.
 */
export function flag(v: boolean | string | undefined, otherwise: boolean): boolean {
  return typeof v === 'string' ? !/^(false|0|off|no)$/i.test(v.trim()) : v ?? otherwise;
}
