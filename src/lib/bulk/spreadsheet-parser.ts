import * as XLSX from "xlsx";
import {
  getAttributeDef,
  isNumericAttributeKind,
  STUDENT_ATTRIBUTES,
} from "./dynamic-policy";
import {
  BulkStudentRow,
  DEFAULT_MAX_BATCH_ROWS,
  DEFAULT_MAX_FILE_SIZE_BYTES,
  ParsedSpreadsheetResult,
  RowValidationIssue,
} from "./types";

const STUDENT_ID_ALIASES = new Set([
  "student_id",
  "studentid",
  "student id",
  "id",
  "roll_no",
  "roll no",
  "rollno",
  "roll_number",
  "roll number",
]);

const CGPA_ALIASES = new Set([
  "cgpa",
  "gpa",
  "cumulative_gpa",
  "cumulative gpa",
  "grade_point",
]);

const BACKLOGS_ALIASES = new Set([
  "active_backlogs",
  "active backlogs",
  "activebacklogs",
  "backlogs",
  "active_arrears",
  "active arrears",
  "arrears",
  "standing_backlogs",
]);

const MISSING_TOKENS = new Set([
  "",
  "na",
  "n/a",
  "null",
  "none",
  "missing",
  "-",
  "--",
  "undefined",
]);

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, "_");
}

function findColumnMatches(
  headers: string[],
  aliases: Set<string>
): string[] {
  return headers.filter((h) => {
    const norm = normalizeHeader(h);
    const spaceNorm = h.trim().toLowerCase();
    return aliases.has(norm) || aliases.has(spaceNorm);
  });
}

function isMissingToken(raw: string): boolean {
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

function getFileExtension(fileName: string): "csv" | "xlsx" | "xls" | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  if (lower.endsWith(".xls")) return "xls";
  return null;
}

export function detectAttributeColumnMappings(
  headers: string[],
  overrides?: Record<string, string | null>,
  extraKeys: string[] = []
): Record<string, string | null> {
  const mappings: Record<string, string | null> = {};
  const allKeys = new Set<string>([
    ...STUDENT_ATTRIBUTES.map((a) => a.key),
    ...extraKeys,
    ...Object.keys(overrides ?? {}),
  ]);

  const heuristicMatch = (key: string): string | undefined => {
    const clean = (h: string) =>
      normalizeHeader(h).replace(/[^a-z0-9_]/g, "");
    if (key === "tenth_percent") {
      return headers.find((h) =>
        /(?:^|_)(10|10th|tenth|ssc|matric)(?:_|$)/.test(clean(h))
      );
    }
    if (key === "twelfth_percent") {
      return headers.find((h) =>
        /(?:^|_)(12|12th|twelfth|hsc|inter|intermediate)(?:_|$)/.test(clean(h))
      );
    }
    if (key === "diploma_percent") {
      return headers.find((h) => /diploma/.test(clean(h)));
    }
    if (key === "cgpa") {
      return headers.find(
        (h) =>
          /(?:^|_)(cgpa|gpa)(?:_|$)/.test(clean(h)) &&
          !/pg|postgrad|mtech|mca|mba/.test(clean(h))
      );
    }
    if (key === "active_backlogs") {
      return headers.find((h) =>
        /(active.*backlog|backlog|arrear)/.test(clean(h)) &&
        !/total|history|past/.test(clean(h))
      );
    }
    return undefined;
  };

  for (const key of allKeys) {
    if (overrides && key in overrides) {
      const chosen = overrides[key];
      mappings[key] = chosen && headers.includes(chosen) ? chosen : null;
      continue;
    }
    const def = getAttributeDef(key);
    const aliasSet = new Set(def.aliases.map((a) => normalizeHeader(a)));
    aliasSet.add(normalizeHeader(key));
    const match =
      headers.find((h) => aliasSet.has(normalizeHeader(h))) ??
      heuristicMatch(key);
    mappings[key] = match ?? null;
  }

  return mappings;
}

export function parseSpreadsheetBuffer(
  buffer: ArrayBuffer | Uint8Array | Buffer,
  fileName: string,
  options?: {
    maxRows?: number;
    maxFileSizeBytes?: number;
    dynamicMode?: boolean;
    requiredAttributes?: string[];
    columnMappingOverrides?: Record<string, string | null>;
  }
): ParsedSpreadsheetResult {
  const maxRows = options?.maxRows ?? DEFAULT_MAX_BATCH_ROWS;
  const maxFileSizeBytes =
    options?.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;

  const fileType = getFileExtension(fileName);
  const emptyResult = (
    fileErrors: string[],
    ext: "csv" | "xlsx" | "xls" = fileType ?? "csv"
  ): ParsedSpreadsheetResult => ({
    fileName,
    fileType: ext,
    totalRowsDetected: 0,
    validRowsCount: 0,
    missingInfoRowsCount: 0,
    rejectedRowsCount: 0,
    emptyRowsSkipped: 0,
    duplicateStudentIds: [],
    detectedColumns: [],
    columnMapping: {
      student_id: null,
      cgpa: null,
      active_backlogs: null,
    },
    rows: [],
    fileErrors,
  });

  if (!fileType) {
    return emptyResult([
      `Unsupported file format for "${fileName}". Please upload a .csv, .xlsx, or .xls file.`,
    ]);
  }

  const byteLength =
    buffer instanceof ArrayBuffer ? buffer.byteLength : buffer.byteLength;
  if (byteLength === 0) {
    return emptyResult(["Uploaded file is empty."], fileType);
  }
  if (byteLength > maxFileSizeBytes) {
    return emptyResult(
      [
        `File size (${(byteLength / (1024 * 1024)).toFixed(
          2
        )} MB) exceeds the maximum allowed limit of ${(
          maxFileSizeBytes /
          (1024 * 1024)
        ).toFixed(1)} MB.`,
      ],
      fileType
    );
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "array" });
  } catch {
    return emptyResult(
      ["Could not parse spreadsheet. Ensure the file is a valid CSV or Excel workbook."],
      fileType
    );
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return emptyResult(["Spreadsheet contains no worksheets."], fileType);
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (!rawMatrix || rawMatrix.length === 0) {
    return emptyResult(["Spreadsheet is empty."], fileType);
  }

  const headerRow = (rawMatrix[0] ?? []).map((cell) => String(cell ?? "").trim());
  const nonEmptyHeaders = headerRow.filter((h) => h.length > 0);
  if (nonEmptyHeaders.length === 0) {
    return emptyResult(["Spreadsheet header row is empty."], fileType);
  }

  const dynamicMode = Boolean(
    options?.dynamicMode ||
      (options?.requiredAttributes && options.requiredAttributes.length > 0)
  );
  const idMatches = findColumnMatches(nonEmptyHeaders, STUDENT_ID_ALIASES);
  const cgpaMatches = findColumnMatches(nonEmptyHeaders, CGPA_ALIASES);
  const backlogMatches = findColumnMatches(nonEmptyHeaders, BACKLOGS_ALIASES);

  const attributeMappings = detectAttributeColumnMappings(
    nonEmptyHeaders,
    options?.columnMappingOverrides,
    options?.requiredAttributes ?? []
  );

  const fileErrors: string[] = [];
  if (idMatches.length === 0) {
    fileErrors.push(
      "Missing required column: student_id (accepted headers: student_id, Student ID, StudentID)."
    );
  } else if (idMatches.length > 1) {
    fileErrors.push(
      `Ambiguous student_id columns detected: ${idMatches.join(", ")}. Keep only one.`
    );
  }

  if (!dynamicMode) {
    if (cgpaMatches.length === 0) {
      fileErrors.push(
        "Missing required column: cgpa (accepted headers: cgpa, CGPA, GPA)."
      );
    } else if (cgpaMatches.length > 1) {
      fileErrors.push(
        `Ambiguous cgpa columns detected: ${cgpaMatches.join(", ")}. Keep only one.`
      );
    }

    if (backlogMatches.length === 0) {
      fileErrors.push(
        "Missing required column: active_backlogs (accepted headers: active_backlogs, Active Backlogs, Backlogs)."
      );
    } else if (backlogMatches.length > 1) {
      fileErrors.push(
        `Ambiguous active_backlogs columns detected: ${backlogMatches.join(", ")}. Keep only one.`
      );
    }
  }

  const resolvedCgpaCol =
    attributeMappings.cgpa ?? (cgpaMatches.length === 1 ? cgpaMatches[0] : null);
  const resolvedBacklogsCol =
    attributeMappings.active_backlogs ??
    (backlogMatches.length === 1 ? backlogMatches[0] : null);

  const columnMapping = {
    student_id: idMatches.length === 1 ? idMatches[0] : null,
    cgpa: resolvedCgpaCol,
    active_backlogs: resolvedBacklogsCol,
  };

  const missingRequiredAttributes = (options?.requiredAttributes ?? []).filter(
    (attrKey) => !attributeMappings[attrKey]
  );

  if (fileErrors.length > 0) {
    return {
      ...emptyResult(fileErrors, fileType),
      detectedColumns: nonEmptyHeaders,
      columnMapping,
      attributeMappings,
      missingRequiredAttributes,
    };
  }

  const dataRows = rawMatrix.slice(1);
  if (dataRows.length === 0) {
    return {
      ...emptyResult(["Spreadsheet contains headers but no student rows."], fileType),
      detectedColumns: nonEmptyHeaders,
      columnMapping,
      attributeMappings,
      missingRequiredAttributes,
    };
  }

  const idIdx = headerRow.indexOf(columnMapping.student_id!);
  const cgpaIdx = columnMapping.cgpa ? headerRow.indexOf(columnMapping.cgpa) : -1;
  const backlogIdx = columnMapping.active_backlogs
    ? headerRow.indexOf(columnMapping.active_backlogs)
    : -1;

  // Track non-empty rows and detect duplicates
  const parsedRows: BulkStudentRow[] = [];
  let emptyRowsSkipped = 0;
  const studentIdCounts = new Map<string, number>();

  // First pass: build raw row objects and count student IDs
  const preliminary: {
    rowNumber: number;
    studentId: string;
    rawCgpa: string;
    rawBacklogs: string;
    metadata: Record<string, string>;
  }[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const rowArr = dataRows[i] ?? [];
    const cells = headerRow.map((_, colIdx) =>
      String(rowArr[colIdx] ?? "").trim()
    );
    const isAllEmpty = cells.every((c) => c === "");
    if (isAllEmpty) {
      emptyRowsSkipped++;
      continue;
    }

    const rowNumber = i + 2; // 1-indexed spreadsheet row (row 1 is header)
    const studentId = cells[idIdx] ?? "";
    const rawCgpa = cgpaIdx >= 0 ? (cells[cgpaIdx] ?? "") : "";
    const rawBacklogs = backlogIdx >= 0 ? (cells[backlogIdx] ?? "") : "";

    const metadata: Record<string, string> = {};
    headerRow.forEach((colName, colIdx) => {
      if (colName && colIdx !== idIdx && cells[colIdx]) {
        metadata[colName] = cells[colIdx];
      }
    });
    // Also attach normalized mapped attribute keys so dynamic rule evaluator resolves manual/auto mappings directly
    for (const [attrKey, colHeader] of Object.entries(attributeMappings)) {
      if (!colHeader) continue;
      const mappedIdx = headerRow.indexOf(colHeader);
      if (mappedIdx >= 0 && cells[mappedIdx]) {
        metadata[`__attr_${attrKey}`] = cells[mappedIdx];
      }
    }

    if (studentId) {
      const key = studentId.toUpperCase();
      studentIdCounts.set(key, (studentIdCounts.get(key) ?? 0) + 1);
    }

    preliminary.push({
      rowNumber,
      studentId,
      rawCgpa,
      rawBacklogs,
      metadata,
    });
  }

  if (preliminary.length === 0) {
    return {
      ...emptyResult(["All data rows in the spreadsheet are empty."], fileType),
      detectedColumns: nonEmptyHeaders,
      columnMapping,
      emptyRowsSkipped,
    };
  }

  if (preliminary.length > maxRows) {
    return {
      ...emptyResult(
        [
          `Spreadsheet contains ${preliminary.length} student rows, which exceeds the configured limit of ${maxRows} students per batch.`,
        ],
        fileType
      ),
      detectedColumns: nonEmptyHeaders,
      columnMapping,
      totalRowsDetected: preliminary.length,
      emptyRowsSkipped,
    };
  }

  const duplicateStudentIds = Array.from(studentIdCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([id]) => id);
  const duplicateSet = new Set(duplicateStudentIds);

  let validRowsCount = 0;
  let missingInfoRowsCount = 0;
  let rejectedRowsCount = 0;

  for (const item of preliminary) {
    const issues: RowValidationIssue[] = [];
    let hasError = false;
    let hasMissing = false;

    // 1. Validate Student ID
    if (!item.studentId) {
      hasError = true;
      issues.push({
        rowNumber: item.rowNumber,
        studentId: null,
        field: "student_id",
        severity: "error",
        code: "missing_student_id",
        message: `Row ${item.rowNumber}: Missing Student ID.`,
      });
    } else if (duplicateSet.has(item.studentId.toUpperCase())) {
      hasError = true;
      issues.push({
        rowNumber: item.rowNumber,
        studentId: item.studentId,
        field: "student_id",
        severity: "error",
        code: "duplicate_student_id",
        message: `Row ${item.rowNumber}: Duplicate Student ID "${item.studentId}". Rejected to prevent silent overwrite.`,
      });
    }

    const requiredSet = new Set(options?.requiredAttributes ?? []);
    const validateCgpa = !dynamicMode || requiredSet.has("cgpa") || cgpaIdx >= 0;
    const validateBacklogs =
      !dynamicMode || requiredSet.has("active_backlogs") || backlogIdx >= 0;

    // 2. Validate CGPA (never coerce missing/invalid to 0)
    let cgpa: number | null = null;
    if (validateCgpa) {
      if (isMissingToken(item.rawCgpa)) {
        if (!dynamicMode || requiredSet.has("cgpa")) {
          hasMissing = true;
          issues.push({
            rowNumber: item.rowNumber,
            studentId: item.studentId || null,
            field: "cgpa",
            severity: "warning",
            code: "missing_cgpa",
            message: `Row ${item.rowNumber}: CGPA is missing; will evaluate as insufficient_info if required by policy.`,
          });
        }
      } else {
        const parsedCgpa = Number(item.rawCgpa);
        if (
          Number.isNaN(parsedCgpa) ||
          !Number.isFinite(parsedCgpa) ||
          parsedCgpa < 0 ||
          parsedCgpa > 10
        ) {
          hasError = true;
          issues.push({
            rowNumber: item.rowNumber,
            studentId: item.studentId || null,
            field: "cgpa",
            severity: "error",
            code: "invalid_cgpa",
            message: `Row ${item.rowNumber}: Invalid CGPA "${item.rawCgpa}" (must be a number between 0 and 10).`,
          });
        } else {
          cgpa = parsedCgpa;
        }
      }
    }

    // 3. Validate Active Backlogs (never coerce missing/invalid to 0)
    let activeBacklogs: number | null = null;
    if (validateBacklogs) {
      if (isMissingToken(item.rawBacklogs)) {
        if (!dynamicMode || requiredSet.has("active_backlogs")) {
          hasMissing = true;
          issues.push({
            rowNumber: item.rowNumber,
            studentId: item.studentId || null,
            field: "active_backlogs",
            severity: "warning",
            code: "missing_backlogs",
            message: `Row ${item.rowNumber}: Active backlogs count is missing; will evaluate as insufficient_info if required by policy.`,
          });
        }
      } else {
        const parsedBacklogs = Number(item.rawBacklogs);
        if (
          Number.isNaN(parsedBacklogs) ||
          !Number.isInteger(parsedBacklogs) ||
          parsedBacklogs < 0
        ) {
          hasError = true;
          issues.push({
            rowNumber: item.rowNumber,
            studentId: item.studentId || null,
            field: "active_backlogs",
            severity: "error",
            code: "invalid_backlogs",
            message: `Row ${item.rowNumber}: Invalid active_backlogs "${item.rawBacklogs}" (must be a non-negative integer).`,
          });
        } else {
          activeBacklogs = parsedBacklogs;
        }
      }
    }

    // 4. Validate any additional dynamic policy attributes
    if (dynamicMode) {
      for (const attrKey of requiredSet) {
        if (attrKey === "cgpa" || attrKey === "active_backlogs") continue;
        const def = getAttributeDef(attrKey);
        const rawAttr = item.metadata[`__attr_${attrKey}`] ?? "";
        if (isMissingToken(rawAttr)) {
          hasMissing = true;
          issues.push({
            rowNumber: item.rowNumber,
            studentId: item.studentId || null,
            field: "row",
            severity: "warning",
            code: "missing_cgpa",
            message: `Row ${item.rowNumber}: ${def.label} is missing; will evaluate as insufficient_info if required.`,
          });
          continue;
        }
        if (isNumericAttributeKind(def.valueKind)) {
          const hadPercent = rawAttr.trim().endsWith("%");
          if (hadPercent && def.valueKind === "cgpa") {
            hasError = true;
            issues.push({
              rowNumber: item.rowNumber,
              studentId: item.studentId || null,
              field: "row",
              severity: "error",
              code: "invalid_cgpa",
              message: `Row ${item.rowNumber}: Percentage "${rawAttr}" cannot be used for ${def.label}.`,
            });
            continue;
          }
          const cleaned = hadPercent
            ? rawAttr.trim().slice(0, -1).trim()
            : rawAttr.trim();
          const num = Number(cleaned);
          if (
            !Number.isFinite(num) ||
            (def.min !== undefined && num < def.min) ||
            (def.max !== undefined && num > def.max) ||
            (def.valueKind === "integer" && !Number.isInteger(num))
          ) {
            hasError = true;
            issues.push({
              rowNumber: item.rowNumber,
              studentId: item.studentId || null,
              field: "row",
              severity: "error",
              code: "invalid_cgpa",
              message: `Row ${item.rowNumber}: Invalid ${def.label} "${rawAttr}".`,
            });
          }
        }
      }
    }

    const validationStatus = hasError
      ? "rejected"
      : hasMissing
      ? "valid_missing_info"
      : "valid";

    if (validationStatus === "rejected") rejectedRowsCount++;
    else if (validationStatus === "valid_missing_info") missingInfoRowsCount++;
    else validRowsCount++;

    parsedRows.push({
      rowNumber: item.rowNumber,
      studentId: item.studentId,
      cgpa,
      activeBacklogs,
      rawCgpa: item.rawCgpa,
      rawBacklogs: item.rawBacklogs,
      metadata: item.metadata,
      validationStatus,
      issues,
    });
  }

  return {
    fileName,
    fileType,
    totalRowsDetected: preliminary.length,
    validRowsCount,
    missingInfoRowsCount,
    rejectedRowsCount,
    emptyRowsSkipped,
    duplicateStudentIds,
    detectedColumns: nonEmptyHeaders,
    columnMapping,
    attributeMappings,
    missingRequiredAttributes,
    rows: parsedRows,
    fileErrors: [],
  };
}
