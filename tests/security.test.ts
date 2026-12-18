import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { csvCell, safeJoinCode, masterCodeProof } from '../src/security';
import config from '../firebase.json';
import { readFileSync } from 'node:fs';

describe('Untrusted text and browser policy', () => {
  it('quotes delimiters, escapes quotes and neutralizes formula prefixes', () => {
    for (const prefix of ['=', '+', '-', '@', '\t =', '\r\n+', '\ufeff@', '\u200B=', '\uFF1D']) {
      expect(csvCell(prefix + '1')).toMatch(/^"'/);
    }
    expect(csvCell('A",B\nC')).toBe('"A"",B C"');
    expect(csvCell('Room 120')).toBe('"Room 120"');
  });
  it('rejects unexpected join-code characters and oversized input', () => {
    expect(safeJoinCode(' a-401 ')).toBe('A-401');
    for (const input of ['a/b', '<b>bad</b>', 'a'.repeat(65), '']) expect(safeJoinCode(input)).toBeNull();
  });
  it('blocks inline scripts, embedded objects and framing', () => {
    const headers = Object.fromEntries(config.hosting.headers[0].headers.map(h => [h.key, h.value]));
    const csp = headers['Content-Security-Policy'];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp.match(/script-src [^;]+/)?.[0]).toBe("script-src 'self' https://apis.google.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/");
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
  });
  it('accepts the same master code independent of case but binds each proof to one UID', async () => {
    const key = createHash('sha256').update('EXAMPLE-ONLY').digest('hex');
    const expected = createHash('sha256').update(key + ':first').digest('hex');
    expect(Buffer.from(await masterCodeProof(' Example-only ', 'first')).toString('hex')).toBe(expected);
    expect(Buffer.from(await masterCodeProof('EXAMPLE-ONLY', 'second')).toString('hex')).not.toBe(expected);
  });
  it('uses the database configured for the application', () => {
    const app = JSON.parse(readFileSync('firebase-applet-config.json', 'utf8'));
    expect(config.firestore.database).toBe(app.firestoreDatabaseId);
  });
});
