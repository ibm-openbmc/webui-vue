import { describe, it, expect, vi } from 'vitest';
import {
  sanitizeFileName,
  getPdfFileName,
  createPdfFromCanvas,
  downloadPdfFromCanvas,
} from '@/components/ContextMenu/savePageAs';
import {
  getCommonItems,
  commonActions,
} from '@/components/ContextMenu/commonItems';

describe('savePageAs.js (PDF Export)', () => {
  describe('sanitizeFileName', () => {
    it('sanitizes forbidden characters and replaces spaces', () => {
      expect(sanitizeFileName('Event Logs | OpenBMC? <Test>*')).toBe(
        'Event_Logs_OpenBMC_Test',
      );
    });

    it('returns default fallback for empty/undefined input', () => {
      expect(sanitizeFileName('')).toBe('page');
      expect(sanitizeFileName(null)).toBe('page');
      expect(sanitizeFileName(undefined)).toBe('page');
    });
  });

  describe('getPdfFileName', () => {
    it('uses provided title and appends timestamp with .pdf extension', () => {
      expect(getPdfFileName('System Overview')).toMatch(
        /^System_Overview-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.pdf$/,
      );
    });

    it('falls back to document.title if no title provided', () => {
      document.title = 'Audit Logs';
      expect(getPdfFileName()).toMatch(
        /^Audit_Logs-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.pdf$/,
      );
    });
  });

  describe('createPdfFromCanvas / downloadPdfFromCanvas', () => {
    const makeCanvas = (width, height) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    };

    const stubCanvasApi = () => {
      const ctx = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
      vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
        'data:image/jpeg;base64,dGVzdA==',
      );
    };

    const asText = (bytes) => new TextDecoder('latin1').decode(bytes);

    it('splits a tall canvas across multiple PDF pages', () => {
      stubCanvasApi();
      // Page width 595pt -> scale 0.5, so one page holds 1684px of canvas
      const text = asText(createPdfFromCanvas(makeCanvas(1190, 3000)));
      expect(text.startsWith('%PDF-1.4')).toBe(true);
      expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
      expect(text).toContain('/Count 2');
      expect(text.match(/\/Subtype \/Image/g)).toHaveLength(2);
    });

    it('uses a single page for a short canvas', () => {
      stubCanvasApi();
      const text = asText(createPdfFromCanvas(makeCanvas(1190, 800)));
      expect(text).toContain('/Count 1');
      expect(text.match(/\/Subtype \/Image/g)).toHaveLength(1);
    });

    it('writes xref offsets that point at each object', () => {
      stubCanvasApi();
      const text = asText(createPdfFromCanvas(makeCanvas(1190, 800)));
      const xref = text.slice(text.indexOf('xref\n'));
      const entries = xref.match(/^\d{10} 00000 n $/gm);
      expect(entries).toHaveLength(5);
      entries.forEach((entry, i) => {
        const offset = parseInt(entry, 10);
        expect(text.slice(offset, offset + 8)).toBe(`${i + 1} 0 obj\n`);
      });
    });

    it('downloadPdfFromCanvas downloads the PDF with the given file name', () => {
      stubCanvasApi();
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-pdf');
      URL.revokeObjectURL = vi.fn();
      let downloadName;
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function () {
          downloadName = this.download;
        });

      downloadPdfFromCanvas(makeCanvas(1190, 800), 'test.pdf');

      expect(downloadName).toBe('test.pdf');
      expect(URL.createObjectURL.mock.calls[0][0].type).toBe('application/pdf');
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-pdf');

      clickSpy.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    });
  });

  describe('commonItems savePageAs integration', () => {
    it('savePageAs item is enabled in commonItems', () => {
      const saveItem = getCommonItems().find((i) => i.key === 'savePageAs');
      expect(saveItem).toBeDefined();
      expect(saveItem.disabled).toBeFalsy();
    });

    it('savePageAs is handled by the host, not by commonActions', () => {
      expect(commonActions.savePageAs).toBeUndefined();
    });
  });
});
