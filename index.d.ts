export interface Options { tokens?: number; count?: (text: string) => number; indent?: number }
export interface JsonResult { value: unknown; text: string; tokens: number; truncated: boolean; original: number }
export interface TextResult { text: string; tokens: number; truncated: boolean; original: number }
export function shrinkJson(value: unknown, opts?: Options): JsonResult;
export function shrinkText(text: string, opts?: Omit<Options, 'indent'>): TextResult;
export function shrinkToolResult(result: unknown, opts?: Options): TextResult | JsonResult;
export function shrinkMany(results: unknown[], opts?: Omit<Options, 'indent'>): Array<TextResult | JsonResult>;
