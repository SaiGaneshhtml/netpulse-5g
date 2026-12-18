import { kpiStatus, kpiText } from './kpi';
import { KpiInfo } from './models';

const low: KpiInfo = { id: 'a', name: 'A', group: 'Access', unit: '%', explanation: '', bad: 'low', warning: 98, critical: 95 };
const high: KpiInfo = { id: 'b', name: 'B', group: 'Quality', unit: 'ms', explanation: '', bad: 'high', warning: 20, critical: 35 };
const plain: KpiInfo = { id: 'c', name: 'C', group: 'Traffic', unit: 'Mbps', explanation: '', bad: null, warning: null, critical: null };

describe('kpiStatus', () => {
  it('flags values that fall below the limits', () => {
    expect([99, 97, 90].map(v => kpiStatus(low, v))).toEqual(['healthy', 'warning', 'critical']);
  });

  it('flags values that rise above the limits', () => {
    expect([10, 25, 40].map(v => kpiStatus(high, v))).toEqual(['healthy', 'warning', 'critical']);
  });

  it('gives no status without limits or a value', () => {
    expect(kpiStatus(plain, 500)).toBeNull();
    expect(kpiStatus(low, null)).toBeNull();
  });
});

describe('kpiText', () => {
  it('uses sensible decimals', () => {
    expect(kpiText(low, 99.061)).toBe('99.06');
    expect(kpiText(high, 12.34)).toBe('12.3');
    expect(kpiText(plain, 1234.5)).toMatch(/^1.?235$/);
  });

  it('says when a value is missing', () => {
    expect(kpiText(low, null)).toBe('Not available');
  });
});
