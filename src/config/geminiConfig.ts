/**
 * Centralized AI Retry & Error Classification Helpers (Server-Backed Gemini)
 */

export const AI_RETRY_CONFIG = {
  maxRetries: 2,
  baseRetryDelayMs: 1000,
  maxRetryDelayMs: 6000,
};

export interface ClassifiedAiError {
  httpStatus: number;
  code:
    | 'SERVICE_UNAVAILABLE_503'
    | 'RATE_LIMIT_429'
    | 'SERVER_ERROR_5XX'
    | 'AUTH_ERROR'
    | 'NOT_FOUND_404'
    | 'NETWORK_ERROR'
    | 'BAD_REQUEST'
    | 'MISSING_API_KEY'
    | 'UNKNOWN';
  isRetryable: boolean;
  userMessageBn: string;
  technicalDetails: string;
}

export function classifyAiError(error: unknown, httpStatusHint = 0): ClassifiedAiError {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const anyErr = error as Record<string, any> | undefined;

  let status =
    httpStatusHint ||
    (typeof anyErr?.httpStatus === 'number' ? anyErr.httpStatus : 0) ||
    (typeof anyErr?.status === 'number' ? anyErr.status : 0) ||
    (typeof anyErr?.statusCode === 'number' ? anyErr.statusCode : 0);

  if (!status) {
    if (/\b503\b|UNAVAILABLE|overloaded|temporarily unavailable|high demand/i.test(rawMessage)) {
      status = 503;
    } else if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate limit|too many requests/i.test(rawMessage)) {
      status = 429;
    } else if (/\b502\b|Bad Gateway/i.test(rawMessage)) {
      status = 502;
    } else if (/\b504\b|Gateway Timeout/i.test(rawMessage)) {
      status = 504;
    } else if (/\b500\b|INTERNAL/i.test(rawMessage)) {
      status = 500;
    } else if (/\b404\b|NOT_FOUND|model.*not found/i.test(rawMessage)) {
      status = 404;
    } else if (
      /\b401\b|\b403\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED|Unauthorized|authentication_error/i.test(
        rawMessage
      )
    ) {
      status = 403;
    }
  }

  const isNetworkError =
    /fetch failed|network|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up|Failed to fetch/i.test(
      rawMessage
    );

  if (status === 401 || status === 403) {
    return {
      httpStatus: status,
      code: 'AUTH_ERROR',
      isRetryable: false,
      userMessageBn:
        'Gemini API Key অনুমোদিত নয় বা মেয়াদোত্তীর্ণ (ত্রুটি ' +
        status +
        ')। অনুগ্রহ করে Settings > Secrets প্যানেলে GEMINI_API_KEY যাচাই করুন।',
      technicalDetails: rawMessage,
    };
  }

  if (status === 429) {
    return {
      httpStatus: 429,
      code: 'RATE_LIMIT_429',
      isRetryable: true,
      userMessageBn:
        'সাময়িক রেট লিমিট বা কোটা অতিক্রান্ত হয়েছে (ত্রুটি ৪২৯)। কয়েক সেকেন্ড অপেক্ষা করে পুনরায় চেষ্টা করুন।',
      technicalDetails: rawMessage,
    };
  }

  if (status === 503) {
    return {
      httpStatus: 503,
      code: 'SERVICE_UNAVAILABLE_503',
      isRetryable: true,
      userMessageBn:
        'এআই সার্ভার বর্তমানে অতিরিক্ত চাপের কারণে সাময়িকভাবে ব্যস্ত রয়েছে (ত্রুটি ৫০০/৫০৩)। আপনার ফর্মের তথ্য সুরক্ষিত আছে; অনুগ্রহ করে আবার চেষ্টা করুন।',
      technicalDetails: rawMessage,
    };
  }

  if (status === 500 || status === 502 || status === 504) {
    return {
      httpStatus: status,
      code: 'SERVER_ERROR_5XX',
      isRetryable: true,
      userMessageBn: `এআই সার্ভারে সাময়িক কারিগরি ত্রুটি দেখা দিয়েছে (ত্রুটি ${status})। অনুগ্রহ করে "পুনরায় চেষ্টা করুন" বাটনে ক্লিক করুন।`,
      technicalDetails: rawMessage,
    };
  }

  if (status === 404) {
    return {
      httpStatus: 404,
      code: 'NOT_FOUND_404',
      isRetryable: false,
      userMessageBn: 'অনুরোধকৃত এআই মডেলটি পাওয়া যায়নি (ত্রুটি ৪০৪)।',
      technicalDetails: rawMessage,
    };
  }

  if (isNetworkError) {
    return {
      httpStatus: 503,
      code: 'NETWORK_ERROR',
      isRetryable: true,
      userMessageBn:
        'ইন্টারনেট বা এআই সার্ভারে সংযোগে সাময়িক বিঘ্ন ঘটেছে। আপনার ফর্মের সকল তথ্য সুরক্ষিত আছে; সংযোগ যাচাই করে পুনরায় চেষ্টা করুন।',
      technicalDetails: rawMessage,
    };
  }

  return {
    httpStatus: status || 500,
    code: 'UNKNOWN',
    isRetryable: false,
    userMessageBn: `এআই অনুরোধ সম্পন্ন করা যায়নি: ${rawMessage}`,
    technicalDetails: rawMessage,
  };
}
