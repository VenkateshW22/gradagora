import { parse } from 'csv-parse/sync';
import {
  MAX_STUDENT_IMPORT_ROWS,
  StudentImportRowSchema,
  type StudentImportRow,
  type StudentImportRowError,
} from '@gradagora/contracts';

const REQUIRED_HEADERS = [
  'email',
  'roll_number',
  'branch',
  'batch_year',
  'current_cgpa',
  'active_backlogs',
] as const;

export interface ParsedStudentCsv {
  totalRows: number;
  validRows: StudentImportRow[];
  errors: StudentImportRowError[];
}

export function parseAndValidateStudentCsv(csvContent: string): ParsedStudentCsv {
  const trimmed = csvContent.trim();
  if (!trimmed) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [{ row: 1, message: 'CSV content is empty' }],
    };
  }

  let rawRecords: Array<Record<string, string>>;
  let headers: string[] = [];

  try {
    rawRecords = parse(trimmed, {
      columns: (headerRow: string[]) => {
        headers = headerRow.map((h) => h.trim().toLowerCase());
        return headers;
      },
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;
  } catch (err) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: 1,
          message: `CSV parse error: ${err instanceof Error ? err.message : 'invalid syntax'}`,
        },
      ],
    };
  }

  const missingHeaders = REQUIRED_HEADERS.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: 1,
          message: `Missing required CSV header(s): ${missingHeaders.join(', ')}`,
        },
      ],
    };
  }

  if (rawRecords.length > MAX_STUDENT_IMPORT_ROWS) {
    return {
      totalRows: rawRecords.length,
      validRows: [],
      errors: [
        {
          row: 1,
          message: `CSV exceeds maximum allowed row limit of ${MAX_STUDENT_IMPORT_ROWS}`,
        },
      ],
    };
  }

  const validRows: StudentImportRow[] = [];
  const errors: StudentImportRowError[] = [];

  rawRecords.forEach((record, index) => {
    const rowNumber = index + 2; // 1-indexed including header row
    const result = StudentImportRowSchema.safeParse(record);
    if (!result.success) {
      const msg = result.error.issues
        .map((issue) => `${issue.path.join('.') || 'row'}: ${issue.message}`)
        .join('; ');
      errors.push({ row: rowNumber, message: msg });
      return;
    }
    validRows.push(result.data);
  });

  return {
    totalRows: rawRecords.length,
    validRows,
    errors,
  };
}
