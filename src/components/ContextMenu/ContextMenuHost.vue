<template>
  <!-- Single right-click context menu for the authenticated app -->
  <context-menu ref="contextMenuRef" :items="items" @action="onAction" />

  <!-- Screenshot preview modal -->
  <BModal
    v-model="screenshotModalOpen"
    :title="$t('global.contextMenu.screenshotTitle')"
    size="xl"
  >
    <img
      v-if="screenshotDataUrl"
      :src="screenshotDataUrl"
      alt="Page screenshot"
      style="width: 100%; height: auto"
    />
    <template #footer>
      <BButton variant="secondary" @click="downloadScreenshotPdf">
        {{ $t('global.contextMenu.screenshotDownloadPdf') }}
      </BButton>
      <BButton variant="primary" @click="downloadScreenshot">
        {{ $t('global.contextMenu.screenshotDownload') }}
      </BButton>
    </template>
  </BModal>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ContextMenu from '@/components/Global/ContextMenu.vue';
import useToastComposable from '@/components/Composables/useToastComposable';
import GlobalStore from '@/store/modules/GlobalStore';
import { getCommonItems, commonActions } from './commonItems';
import { getHeaderItems, headerActions } from './headerItems';
import { mergeWithPageItems, getPageHandler } from './contextMenuRegistry';

const NAVIGATION_SELECTOR = '.app-navigation';
const HEADER_SELECTOR = '.app-header';

const { t } = useI18n();
const route = useRoute();
const toast = useToastComposable();
const globalStore = GlobalStore();

const isCustomContextMenuEnabled = computed(
  () => globalStore.isCustomContextMenuGetter,
);

const contextMenuRef = ref(null);
const zone = ref('page');
const openCount = ref(0);
const screenshotModalOpen = ref(false);
const screenshotDataUrl = ref(null);
// Kept outside of reactive state; canvases are large and need no tracking.
let screenshotCanvas = null;
// Text selected when the menu was opened. Copy is offered only if not empty.
const selectedText = ref('');
// Link under the cursor when the menu was opened, if any.
const linkEl = ref(null);

// Closest real link under the target. javascript: links are not offered.
const getLink = (target) => {
  const a = target.closest?.('a[href]');
  return a && a.protocol !== 'javascript:' ? a : null;
};
const isWebLink = (a) => a.protocol === 'http:' || a.protocol === 'https:';

// Browsers do not let a page open a private/incognito window, and Firefox in
// macOS full-screen turns a popup request into a tab, so there are no
// "Open link in private window" or "Open link in new window" items.
const getLinkItems = () => {
  const a = linkEl.value;
  if (!a) return [];
  const web = isWebLink(a);
  return [
    ...(web
      ? [
          { key: 'openLink', label: t('global.contextMenu.openLink') },
          {
            key: 'openLinkNewTab',
            label: t('global.contextMenu.openLinkNewTab'),
          },
        ]
      : []),
    { key: 'copyLink', label: t('global.contextMenu.copyLinkAddress') },
    { divider: true, key: 'div-link' },
  ];
};

// Text selected on the page, including inside inputs and textareas, which
// window.getSelection() does not report. Password fields are never copied.
const getSelectedText = () => {
  const el = document.activeElement;
  if (el?.matches?.('input, textarea') && el.type !== 'password') {
    try {
      const { selectionStart: start, selectionEnd: end } = el;
      if (start !== null && start !== end) return el.value.slice(start, end);
    } catch {
      // Input types such as number or email do not expose a selection range
    }
  }
  return window.getSelection()?.toString() ?? '';
};

// openCount forces a recompute on every open, so non-reactive state such as
// window.history.length is read fresh.
const items = computed(() => {
  openCount.value;
  let list;
  if (zone.value === 'header') list = getHeaderItems();
  else if (zone.value === 'navigation') list = getCommonItems();
  else list = mergeWithPageItems(getCommonItems());
  return [
    ...getLinkItems(),
    ...(selectedText.value
      ? [
          { key: 'copy', label: t('global.contextMenu.copy') },
          { divider: true, key: 'div-copy' },
        ]
      : []),
    ...list,
  ];
});

const onContextMenu = (event) => {
  if (!isCustomContextMenuEnabled.value) return;
  if (event.target.closest?.(HEADER_SELECTOR)) zone.value = 'header';
  else if (event.target.closest?.(NAVIGATION_SELECTOR)) {
    zone.value = 'navigation';
  } else zone.value = 'page';
  // A route can opt out with `meta: { customContextMenu: false }` (see
  // router/routes.js) to keep the native browser menu in the page area.
  if (zone.value === 'page' && route.meta?.customContextMenu === false) return;
  selectedText.value = getSelectedText();
  linkEl.value = getLink(event.target);
  openCount.value++;
  event.preventDefault();
  contextMenuRef.value?.open(event, getKeyboardPosition(event));
};

// Shift+F10 / the Context Menu key fire `contextmenu` too, but some browsers
// report 0,0 for them. Anchor the menu to the focused element instead.
const getKeyboardPosition = (event) => {
  if (event.clientX !== 0 || event.clientY !== 0) return undefined;
  const el = document.activeElement;
  if (!el || el === document.body) return undefined;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + 8, y: rect.bottom };
};

onMounted(() => document.addEventListener('contextmenu', onContextMenu));
onBeforeUnmount(() => {
  document.removeEventListener('contextmenu', onContextMenu);
});

// Clipboard API needs a secure context (https); fall back to execCommand.
const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Not available or denied: use the legacy path below
  }
  const previous = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
  } finally {
    area.remove();
    previous?.focus?.({ preventScroll: true });
  }
};

const onAction = async (key) => {
  if (key === 'copy') {
    await copyText(selectedText.value);
    return;
  }
  if (key.startsWith('openLink') || key === 'copyLink') {
    onLinkAction(key);
    return;
  }
  if (key === 'screenshot' && !getPageHandler(key)) {
    await captureScreenshot();
    return;
  }
  let handler;
  if (zone.value === 'header') {
    handler = headerActions[key] ?? commonActions[key];
  } else if (zone.value === 'navigation') {
    handler = commonActions[key];
  } else {
    handler = getPageHandler(key) ?? commonActions[key];
  }
  await handler?.();
};

const onLinkAction = (key) => {
  const a = linkEl.value;
  if (!a) return;
  const href = a.href;
  switch (key) {
    case 'openLink':
      // Click the anchor itself so router-links navigate without a reload
      a.click();
      break;
    case 'openLinkNewTab':
      window.open(href, '_blank', 'noopener,noreferrer');
      break;
    case 'copyLink':
      copyText(href);
      break;
  }
};

const getCaptureDimensions = () => ({
  width: document.documentElement.scrollWidth || document.body.scrollWidth,
  height: document.documentElement.scrollHeight || document.body.scrollHeight,
  windowWidth: document.documentElement.clientWidth || window.innerWidth,
  windowHeight: document.documentElement.clientHeight || window.innerHeight,
});

// Captures the whole page (without the context menu) into a canvas.
const capturePageCanvas = async () => {
  const { default: html2canvas } = await import('html2canvas');
  const dims = getCaptureDimensions();
  return html2canvas(document.body, {
    useCORS: true,
    allowTaint: true,
    scrollX: 0,
    scrollY: 0,
    width: dims.width,
    height: dims.height,
    windowWidth: dims.windowWidth,
    windowHeight: dims.windowHeight,
    scale: 2,
    onclone: (clonedDoc) => {
      clonedDoc
        .querySelectorAll('.context-menu, [data-context-menu]')
        .forEach((el) => el.remove());
    },
    ignoreElements: (element) =>
      element.classList?.contains('context-menu') ||
      element.closest?.('.context-menu') ||
      element.hasAttribute?.('data-html2canvas-ignore'),
  });
};

const captureScreenshot = async () => {
  try {
    const canvas = await capturePageCanvas();
    screenshotCanvas = canvas;
    screenshotDataUrl.value = canvas.toDataURL('image/png');
    screenshotModalOpen.value = true;
  } catch {
    toast.infoToast(t('global.contextMenu.screenshotUnavailable'));
  }
};

const getScreenshotFileName = (extension) =>
  `${String(route.name || 'page')}-screenshot-${new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/:/g, '-')}.${extension}`;

const downloadScreenshot = () => {
  if (!screenshotDataUrl.value) return;
  const a = document.createElement('a');
  a.href = screenshotDataUrl.value;
  a.download = getScreenshotFileName('png');
  a.click();
  screenshotModalOpen.value = false;
};

// Builds a single-page PDF embedding the canvas as a JPEG (DCTDecode), so no
// PDF library is needed. The page is the size of the capture (1 css px = 1 pt).
const buildPdfFromCanvas = (canvas) => {
  const PDF_MAX_UNITS = 14400; // Maximum page dimension allowed by PDF viewers
  const CAPTURE_SCALE = 2; // html2canvas scale used in capturePageCanvas
  const jpegBase64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  const jpeg = Uint8Array.from(atob(jpegBase64), (c) => c.charCodeAt(0));

  let pageWidth = canvas.width / CAPTURE_SCALE;
  let pageHeight = canvas.height / CAPTURE_SCALE;
  const fit = Math.min(1, PDF_MAX_UNITS / Math.max(pageWidth, pageHeight));
  pageWidth = Math.round(pageWidth * fit * 100) / 100;
  pageHeight = Math.round(pageHeight * fit * 100) / 100;

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  const write = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObject = (id) => {
    offsets[id] = length;
    write(`${id} 0 obj\n`);
  };

  const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;

  write('%PDF-1.4\n');
  startObject(1);
  write('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  startObject(2);
  write('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  startObject(3);
  write(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
  );
  startObject(4);
  write(
    `<< /Type /XObject /Subtype /Image /Width ${canvas.width} ` +
      `/Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
      `/Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  write(jpeg);
  write('\nendstream\nendobj\n');
  startObject(5);
  write(
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
  );

  const xrefOffset = length;
  write('xref\n0 6\n0000000000 65535 f \n');
  for (let id = 1; id <= 5; id += 1) {
    write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  write(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
};

const downloadScreenshotPdf = () => {
  if (!screenshotCanvas) return;
  const url = URL.createObjectURL(buildPdfFromCanvas(screenshotCanvas));
  const a = document.createElement('a');
  a.href = url;
  a.download = getScreenshotFileName('pdf');
  a.click();
  URL.revokeObjectURL(url);
  screenshotModalOpen.value = false;
};
</script>
