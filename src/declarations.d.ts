declare module 'word-extractor' {
  export interface ExtractedWordDocument {
    getBody(): string;
    getHeaders?(options?: { includeFooters?: boolean }): string;
    getFooters?(): string;
    getFootnotes?(): string;
    getEndnotes?(): string;
  }

  export default class WordExtractor {
    extract(filePathOrBuffer: string | Buffer): Promise<ExtractedWordDocument>;
  }
}

declare module 'mammoth' {
  export function extractRawText(input: {
    buffer: Buffer;
  }): Promise<{ value: string; messages: unknown[] }>;
}
