import { describe, expect, it } from 'vitest';
import * as charts from './index';
import type { ChartApi, ChartOptions } from './types';

class ElementStub {
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly children: ElementStub[] = [];
  readonly ownerDocument: DocumentStub;
  parent: ElementStub | null = null;
  width = 0;
  height = 0;
  tabIndex = -1;
  textContent = '';

  constructor(
    readonly tagName: string,
    document: DocumentStub,
  ) {
    this.ownerDocument = document;
  }

  append(...children: ElementStub[]) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }

  insertBefore(child: ElementStub, before: ElementStub) {
    child.parent = this;
    const index = this.children.indexOf(before);
    this.children.splice(index < 0 ? this.children.length : index, 0, child);
  }

  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }

  setAttribute() {}
  getAttribute() {
    return null;
  }
  addEventListener() {}
  removeEventListener() {}
  getContext() {
    return { setTransform() {} };
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 420, height: 260 };
  }
}

class DocumentStub {
  readonly defaultView = {
    devicePixelRatio: 1,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ addEventListener() {}, removeEventListener() {} }),
    setTimeout,
  };

  createElement(tagName: string) {
    return new ElementStub(tagName, this);
  }
}

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 11, 1, 14, 30);

function bars(n: number, start = 0) {
  return Array.from({ length: n }, (_, i) => {
    const c = 100 + i;
    return { time: T0 + (start + i) * MINUTE, open: c, high: c + 1, low: c - 1, close: c };
  });
}

function create(options: ChartOptions = {}): ChartApi {
  const document = new DocumentStub();
  const host = document.createElement('div') as unknown as HTMLElement;
  return charts.createChart(host, { autoSize: false, width: 420, height: 260, ...options });
}

function failureCode(work: () => unknown) {
  try {
    work();
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

describe('rightOffset', () => {
  it('fitContent leaves rightOffset empty slots after the last bar', () => {
    const chart = create({ rightOffset: 3 });
    chart.addSeries('candlestick').setData(bars(50));
    chart.fitContent();
    expect(chart.getVisibleRange()).toEqual({ from: 0, to: 52 });
    chart.destroy();
  });

  it('without the option the last bar sits at the right edge, as before', () => {
    const chart = create();
    chart.addSeries('candlestick').setData(bars(50));
    chart.fitContent();
    expect(chart.getVisibleRange()).toEqual({ from: 0, to: 49 });
    chart.setVisibleRange({ from: 40, to: 60 });
    expect(chart.getVisibleRange().to).toBe(49);
    chart.destroy();
  });

  it('a range can scroll at most rightOffset slots past the last bar', () => {
    const chart = create({ rightOffset: 3 });
    chart.addSeries('candlestick').setData(bars(50));
    chart.setVisibleRange({ from: 40, to: 60 });
    expect(chart.getVisibleRange()).toEqual({ from: 32, to: 52 });
    chart.destroy();
  });

  it('a new bar keeps the gap while the view follows the latest bar', () => {
    const chart = create({ rightOffset: 3 });
    const series = chart.addSeries('candlestick');
    series.setData(bars(50));
    chart.setVisibleRange({ from: 32, to: 52 });
    series.update(bars(1, 50)[0]!);
    expect(chart.getVisibleRange()).toEqual({ from: 33, to: 53 });
    chart.destroy();
  });

  it('a whole new data set keeps a followed view on the latest bar plus the gap', () => {
    const chart = create({ rightOffset: 3 });
    const series = chart.addSeries('candlestick');
    series.setData(bars(50));
    chart.setVisibleRange({ from: 32, to: 52 });
    series.setData(bars(55));
    expect(chart.getVisibleRange()).toEqual({ from: 37, to: 57 });
    chart.destroy();
  });

  it('the first data set shows the latest bars and the gap', () => {
    const chart = create({ rightOffset: 3 });
    chart.addSeries('candlestick').setData(bars(300));
    expect(chart.getVisibleRange().to).toBe(302);
    chart.destroy();
  });

  it('scrollToLatest returns to the latest bar plus the gap', () => {
    const chart = create({ rightOffset: 3 });
    chart.addSeries('candlestick').setData(bars(50));
    chart.setVisibleRange({ from: 0, to: 20 });
    chart.scrollToLatest();
    expect(chart.getVisibleRange()).toEqual({ from: 32, to: 52 });
    chart.destroy();
  });

  it('applyOptions changes the gap and keeps a followed view on the latest bar', () => {
    const chart = create({ rightOffset: 3 });
    chart.addSeries('candlestick').setData(bars(50));
    chart.setVisibleRange({ from: 32, to: 52 });
    chart.applyOptions({ rightOffset: 6 });
    expect(chart.getVisibleRange()).toEqual({ from: 35, to: 55 });
    chart.applyOptions({ rightOffset: 0 });
    expect(chart.getVisibleRange()).toEqual({ from: 29, to: 49 });
    chart.destroy();
  });

  it('rejects an offset that is not a whole number from 0 to 500', () => {
    expect(failureCode(() => create({ rightOffset: -1 }))).toBe('INVALID_OPTIONS');
    expect(failureCode(() => create({ rightOffset: 1.5 }))).toBe('INVALID_OPTIONS');
    expect(failureCode(() => create({ rightOffset: 501 }))).toBe('INVALID_OPTIONS');
    expect(failureCode(() => create({ rightOffset: Number.NaN }))).toBe('INVALID_OPTIONS');
  });
});
