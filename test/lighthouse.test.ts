import {describe, expect, it} from 'vitest';
import defaultConfig from 'lighthouse/core/config/default-config.js';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import {AUDITS} from '../src/lighthouse.js';

interface ConfigLike {
  audits?: unknown[];
  categories?: Record<string, {auditRefs: {id: string; weight?: number}[]}>;
}

const config = defaultConfig as unknown as ConfigLike;

describe('the audits Gambit asks Lighthouse for', () => {
  it('include every audit that counts towards the performance score', () => {
    const weighted = config.categories!.performance!.auditRefs.filter(ref => (ref.weight ?? 0) > 0).map(ref => ref.id);
    expect(weighted).toHaveLength(5);
    expect(AUDITS).toEqual(expect.arrayContaining(weighted));
  });

  it('are audits that Lighthouse has', () => {
    const known = (config.audits ?? []).map(audit => String(typeof audit === 'string' ? audit : (audit as {path: string}).path).split('/').pop());
    for (const id of AUDITS) expect(known).toContain(id);
  });

  it('score desktop with the same metrics, because the desktop profile keeps the categories', () => {
    expect((desktopConfig as unknown as ConfigLike).categories).toBeUndefined();
  });
});
