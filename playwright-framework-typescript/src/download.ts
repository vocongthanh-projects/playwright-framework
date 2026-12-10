import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Page } from '@playwright/test';

export interface DownloadedExportFile {
  suggestedFilename: string;
  extension: string;
  sizeBytes: number;
  rawText: string;
  headers: string[];
  rows: Record<string, string>[];
  rawRows: string[][];
  jsonPayload?: unknown;
}

export interface CaptureExportOptions {
  /** Optional list of allowed lowercase file extensions including dot (e.g. ['.csv', '.xlsx']). */
  expectedExtensions?: string[];
  /** Require at least 1 header column when the downloaded file is CSV (default true). */
  requireHeaders?: boolean;
  /** Require at least N data rows when the downloaded file is CSV (default 0). */
  minDataRows?: number;
}

/**
 * Parse RFC-4180 CSV text (UTF-8, BOM-safe) into a 2D array of trimmed cell values.
 */
export function parseCsvRows(csvText: string): string[][] {
  const normalized = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r') {
      if (normalized[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Capture a browser file download, verify non-empty integrity and encoding,
 * and parse CSV / JSON content into structured data for business-level assertions.
 */
export async function captureDownloadedFile(
  page: Page,
  trigger: () => Promise<void>,
  options: CaptureExportOptions = {},
): Promise<DownloadedExportFile> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    trigger(),
  ]);

  const suggestedFilename = download.suggestedFilename();
  if (!suggestedFilename) {
    throw new Error('Downloaded export file has an empty suggested filename');
  }

  const extension = path.extname(suggestedFilename).toLowerCase();
  if (options.expectedExtensions && options.expectedExtensions.length > 0) {
    const allowed = options.expectedExtensions.map((ext) => ext.toLowerCase());
    if (!allowed.includes(extension)) {
      throw new Error(
        `Unexpected export file extension "${extension}" for "${suggestedFilename}". Expected one of: ${allowed.join(', ')}`,
      );
    }
  }

  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Could not resolve temporary file path for download "${suggestedFilename}"`);
  }

  const buffer = fs.readFileSync(filePath);
  if (buffer.byteLength === 0) {
    throw new Error(`Downloaded export file "${suggestedFilename}" is empty (0 bytes)`);
  }

  let rawText = '';
  let headers: string[] = [];
  let rows: Record<string, string>[] = [];
  let rawRows: string[][] = [];
  let jsonPayload: unknown;

  if (extension === '.xlsx') {
    const isZipHeader = buffer.byteLength >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isZipHeader) {
      throw new Error(`Downloaded XLSX file "${suggestedFilename}" does not have a valid ZIP/PK header`);
    }
  } else if (extension === '.json') {
    rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (rawText.includes('\uFFFD')) {
      throw new Error(`Downloaded JSON file "${suggestedFilename}" contains invalid UTF-8 replacement characters`);
    }
    jsonPayload = JSON.parse(rawText);
  } else {
    rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (rawText.includes('\uFFFD')) {
      throw new Error(`Downloaded text/CSV file "${suggestedFilename}" contains invalid UTF-8 replacement characters`);
    }
    if (extension === '.csv') {
      rawRows = parseCsvRows(rawText);
      const requireHeaders = options.requireHeaders ?? true;
      if (requireHeaders && (rawRows.length === 0 || rawRows[0].length === 0)) {
        throw new Error(`Downloaded CSV file "${suggestedFilename}" has no header row`);
      }
      if (rawRows.length > 0) {
        headers = rawRows[0];
        rows = rawRows.slice(1).map((cells) => {
          const record: Record<string, string> = {};
          headers.forEach((header, idx) => {
            record[header] = cells[idx] ?? '';
          });
          return record;
        });
      }
      const minDataRows = options.minDataRows ?? 0;
      if (rows.length < minDataRows) {
        throw new Error(
          `Downloaded CSV file "${suggestedFilename}" has ${rows.length} data rows, expected at least ${minDataRows}`,
        );
      }
    }
  }

  return {
    suggestedFilename,
    extension,
    sizeBytes: buffer.byteLength,
    rawText,
    headers,
    rows,
    rawRows,
    jsonPayload,
  };
}
