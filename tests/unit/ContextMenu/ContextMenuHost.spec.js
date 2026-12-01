import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ContextMenuHost from '@/components/ContextMenu/ContextMenuHost.vue';
import ContextMenu from '@/components/Global/ContextMenu.vue';
import * as savePageAsModule from '@/components/ContextMenu/savePageAs';
import html2canvas from 'html2canvas';

vi.mock('vue-router', () => ({
  useRoute: vi.fn().mockReturnValue({ name: 'overview', meta: {} }),
}));

vi.mock('vue-i18n', async () => {
  const actual = await vi.importActual('vue-i18n');
  return {
    ...actual,
    useI18n: () => ({
      t: (key) => key,
    }),
  };
});

vi.mock('@/components/Composables/useToastComposable', () => ({
  default: () => ({
    infoToast: vi.fn(),
    successToast: vi.fn(),
    errorToast: vi.fn(),
  }),
}));

vi.mock('html2canvas', () => ({
  default: vi.fn().mockResolvedValue({
    width: 800,
    height: 1200,
    toDataURL: vi.fn().mockReturnValue('data:image/jpeg;base64,dGVzdA=='),
  }),
}));

describe('ContextMenuHost.vue', () => {
  let wrapper;
  let originalGetContext;
  let originalToDataURL;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalGetContext = HTMLCanvasElement.prototype.getContext;
    originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;

    URL.createObjectURL = vi
      .fn()
      .mockReturnValue('blob:http://localhost/mock-html');
    URL.revokeObjectURL = vi.fn();

    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    });
    HTMLCanvasElement.prototype.toDataURL = vi
      .fn()
      .mockReturnValue('data:image/jpeg;base64,dGVzdA==');

    wrapper = mount(ContextMenuHost, {
      global: {
        mocks: {
          $t: (key) => key,
        },
        stubs: {
          BModal: {
            props: ['modelValue', 'title', 'okTitle'],
            template: `
              <div v-if="modelValue" class="mock-modal">
                <slot />
                <button class="ok-btn" @click="$emit('ok')">{{ okTitle }}</button>
              </div>
            `,
          },
          ContextMenu: {
            name: 'ContextMenu',
            props: ['items', 'footer'],
            template: '<div class="mock-context-menu" />',
          },
        },
      },
    });
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders context menu and modals correctly', () => {
    expect(wrapper.exists()).toBe(true);
  });

  it('opens the PDF preview modal on savePageAs action', async () => {
    const contextMenu = wrapper.findComponent(ContextMenu);
    contextMenu.vm.$emit('action', 'savePageAs');
    await flushPromises();

    expect(html2canvas).toHaveBeenCalled();
    expect(wrapper.find('.mock-modal img').exists()).toBe(true);
  });

  it('downloads the PDF when the preview modal is confirmed', async () => {
    const downloadSpy = vi
      .spyOn(savePageAsModule, 'downloadPdfFromCanvas')
      .mockImplementation(() => {});

    const contextMenu = wrapper.findComponent(ContextMenu);
    contextMenu.vm.$emit('action', 'savePageAs');
    await flushPromises();

    await wrapper.find('.ok-btn').trigger('click');
    await flushPromises();

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][1]).toMatch(/^overview-.*\.pdf$/);
    downloadSpy.mockRestore();
  });
});
