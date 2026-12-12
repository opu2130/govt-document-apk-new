import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '35mb' }));

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/gi, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtmlToPlainText(html: string): string {
  const cleaned = html
    .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, ' ')
    .replace(/<xml[\s\S]*?<\/xml>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<\/td>/gi, '  ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(cleaned)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripRtfToPlainText(rtf: string): string {
  const decodedUnicode = rtf
    .replace(/\\u(-?\d+)\??/g, (_m, n) => {
      const code = parseInt(n, 10);
      const cp = code < 0 ? code + 65536 : code;
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/\\'([0-9a-f]{2})/gi, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
  return decodedUnicode
    .replace(/\{\\\*[^}]*\}/g, ' ')
    .replace(/\\par\b|\\line\b/g, '\n')
    .replace(/\\tab\b/g, '  ')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractTextFromOfficeOrTextBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ text: string; formatLabel: string }> {
  const ext = path.extname(fileName || '').toLowerCase();
  const isZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b; // PK
  const isOle2 =
    buffer.length >= 4 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;

  const headUtf8 = buffer
    .slice(0, 1024)
    .toString('utf8')
    .replace(/^\ufeff/, '')
    .trimStart();

  // 1. HTML / Word-HTML .doc / .html / .htm
  if (
    ext === '.html' ||
    ext === '.htm' ||
    mimeType === 'text/html' ||
    (!isZip &&
      !isOle2 &&
      /^(<!doctype\s+html|<html|<meta|<w:|<head|<body)/i.test(headUtf8))
  ) {
    const htmlStr = buffer.toString('utf8').replace(/^\ufeff/, '');
    return {
      text: stripHtmlToPlainText(htmlStr),
      formatLabel: ext === '.doc' ? 'HTML Word (.doc)' : 'HTML Document',
    };
  }

  // 2. RTF
  if (
    ext === '.rtf' ||
    mimeType === 'application/rtf' ||
    headUtf8.startsWith('{\\rtf')
  ) {
    return {
      text: stripRtfToPlainText(buffer.toString('utf8')),
      formatLabel: 'RTF Document',
    };
  }

  // 3. DOCX
  if (
    isZip ||
    ext === '.docx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const mammothRes = await mammoth.extractRawText({ buffer });
      if (mammothRes.value && mammothRes.value.trim()) {
        return { text: mammothRes.value.trim(), formatLabel: 'Word (.docx)' };
      }
    } catch (e) {
      console.warn('Mammoth DOCX parse fallback triggered:', e);
    }
    try {
      const extractor = new WordExtractor();
      const doc = await extractor.extract(buffer);
      const body = [
        doc.getHeaders?.({ includeFooters: true }),
        doc.getBody(),
        doc.getFooters?.(),
      ]
        .filter(Boolean)
        .join('\n\n')
        .trim();
      if (body) {
        return { text: body, formatLabel: 'Word (.docx)' };
      }
    } catch (e) {
      console.warn('WordExtractor DOCX fallback failed:', e);
    }
  }

  // 4. Legacy Binary DOC
  if (isOle2 || ext === '.doc' || mimeType === 'application/msword') {
    try {
      const extractor = new WordExtractor();
      const doc = await extractor.extract(buffer);
      const body = [
        doc.getHeaders?.({ includeFooters: true }),
        doc.getBody(),
        doc.getFooters?.(),
      ]
        .filter(Boolean)
        .join('\n\n')
        .trim();
      if (body) {
        return { text: body, formatLabel: 'Word (.doc)' };
      }
    } catch (e) {
      console.warn('WordExtractor DOC extraction warning:', e);
    }
  }

  // 5. Plain text / CSV / Markdown / fallback UTF-8
  const plain = buffer.toString('utf8').replace(/^\ufeff/, '').trim();
  return {
    text: plain,
    formatLabel: ext ? `Text (${ext})` : 'Text Document',
  };
}

// Pure local binary document text parser (DOC / DOCX / RTF / HTML / TXT) - No AI or API keys used
app.post('/api/parse-document-text', async (req, res) => {
  try {
    const { fileBase64, mimeType, fileName } = req.body as {
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    if (!fileBase64 || typeof fileBase64 !== 'string') {
      res.status(400).json({
        error: 'ডকুমেন্ট ডেটা পাওয়া যায়নি।',
      });
      return;
    }

    const cleanBase64 = fileBase64.includes(',')
      ? fileBase64.split(',')[1]
      : fileBase64;
    const fileBuffer = Buffer.from(cleanBase64, 'base64');
    const extracted = await extractTextFromOfficeOrTextBuffer(
      fileBuffer,
      fileName || '',
      (mimeType || '').toLowerCase().trim()
    );

    if (!extracted.text || extracted.text.trim().length < 3) {
      res.status(422).json({
        error:
          'আপলোড করা ফাইলটি থেকে কোনো পাঠযোগ্য লেখা উদ্ধার করা যায়নি। অনুগ্রহ করে ফাইলটি যাচাই করে আবার আপলোড করুন।',
      });
      return;
    }

    res.json({
      text: extracted.text,
      formatLabel: extracted.formatLabel,
    });
  } catch (error: unknown) {
    console.error('Parse document text error:', error);
    res.status(500).json({
      error: 'ডকুমেন্ট থেকে লেখা উদ্ধারে সমস্যা হয়েছে।',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`সরকারি পত্র সহায়ক সার্ভার চলছে: http://localhost:${PORT}`);
  });
}

startServer();
