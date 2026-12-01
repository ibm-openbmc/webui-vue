import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerPageItems,
  mergeWithPageItems,
  getPageHandler,
} from '@/components/ContextMenu/contextMenuRegistry';

describe('contextMenuRegistry.js', () => {
  const commonItems = [
    { key: 'selectAll', label: 'Select all' },
    { key: 'screenshot', label: 'Screenshot' },
    { key: 'savePageAs', label: 'Save page as…' },
  ];

  it('returns common items unchanged when no page items are registered', () => {
    expect(mergeWithPageItems(commonItems)).toEqual(commonItems);
  });

  it('replaces common items with same key and appends additions with expandAll always last', () => {
    const unregister1 = registerPageItems({
      items: [{ key: 'expandAll', label: 'Expand all' }],
      handlers: { expandAll: () => 'expand' },
    });

    const unregister2 = registerPageItems({
      items: [
        { key: 'navigateTo', label: 'Navigate to' },
        { key: 'savePageAs', label: 'Custom Save Page' },
      ],
      handlers: {
        navigateTo: () => 'navigate',
        savePageAs: () => 'custom-save',
      },
    });

    const merged = mergeWithPageItems(commonItems);

    // savePageAs should be replaced in place
    expect(merged[2]).toEqual({
      key: 'savePageAs',
      label: 'Custom Save Page',
    });

    // Divider should be added
    expect(merged[3]).toEqual({ divider: true, key: 'div-page' });

    // navigateTo should come before expandAll
    expect(merged[4]).toEqual({ key: 'navigateTo', label: 'Navigate to' });
    expect(merged[5]).toEqual({ key: 'expandAll', label: 'Expand all' });

    // Last item must be expandAll
    expect(merged[merged.length - 1].key).toBe('expandAll');

    // Handler lookup
    expect(getPageHandler('navigateTo')()).toBe('navigate');
    expect(getPageHandler('savePageAs')()).toBe('custom-save');
    expect(getPageHandler('expandAll')()).toBe('expand');

    unregister1();
    unregister2();

    expect(mergeWithPageItems(commonItems)).toEqual(commonItems);
  });

  it('removes common items listed in a page hide option', () => {
    const unregister = registerPageItems({
      items: [],
      handlers: {},
      hide: ['screenshot'],
    });

    expect(mergeWithPageItems(commonItems).map((i) => i.key)).toEqual([
      'selectAll',
      'savePageAs',
    ]);

    unregister();
    expect(mergeWithPageItems(commonItems)).toEqual(commonItems);
  });
});
