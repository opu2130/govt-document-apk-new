import React, { useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Trash2,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  AiProviderId,
  ByokAiConfig,
  clearStoredByokConfig,
  fetchAvailableGeminiModelsViaXhr,
  getStoredByokConfig,
  sanitizeGeminiModelName,
  testAndVerifyByokKey,
} from '../services/webAiService';

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigChanged?: (config: ByokAiConfig | null) => void;
  contextNoticeBn?: string | null;
}

export const ApiKeySettingsModal: React.FC<ApiKeySettingsModalProps> = ({
  isOpen,
  onClose,
  onConfigChanged,
  contextNoticeBn,
}) => {
  const existing = getStoredByokConfig();

  const [provider, setProvider] = useState<AiProviderId>(
    existing?.provider || 'gemini'
  );
  const [model, setModel] = useState<string>(
    existing?.model || AI_PROVIDER_PRESETS[existing?.provider || 'gemini'].defaultModel
  );
  const [apiKey, setApiKey] = useState<string>(existing?.apiKey || '');
  const [showKey, setShowKey] = useState(false);

  const [isTesting, setIsTesting] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [liveGeminiModels, setLiveGeminiModels] = useState<
    { value: string; label: string }[]
  >([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(!existing?.apiKey);

  const loadGeminiModelsForKey = async (keyToCheck: string, silent = true) => {
    const trimmed = keyToCheck.trim();
    if (!trimmed || trimmed.length < 20) return;
    setIsFetchingModels(true);
    try {
      const models = await fetchAvailableGeminiModelsViaXhr(trimmed);
      if (models.length > 0) {
        setLiveGeminiModels(models);
        setModel((prevModel) => {
          const cleanPrev = sanitizeGeminiModelName(prevModel);
          if (models.some((m) => m.value === cleanPrev)) {
            return cleanPrev;
          }
          return models[0].value;
        });
      }
    } catch (err: any) {
      if (!silent) {
        setErrorMessage(
          err?.message || 'Gemini মডেল তালিকা লোড করা যায়নি।'
        );
      }
    } finally {
      setIsFetchingModels(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const latest = getStoredByokConfig();
    const nextProvider = latest?.provider || 'gemini';
    const nextModel =
      latest?.model || AI_PROVIDER_PRESETS[nextProvider].defaultModel;
    const nextKey = latest?.apiKey || '';
    setProvider(nextProvider);
    setModel(nextModel);
    setApiKey(nextKey);
    setLiveGeminiModels([]);
    setStatusMessage(null);
    setErrorMessage(null);
    if (!nextKey) {
      setShowGuide(true);
    } else if (nextProvider === 'gemini') {
      void loadGeminiModelsForKey(nextKey, true);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || provider !== 'gemini') return;
    const trimmed = apiKey.trim();
    if (!trimmed || trimmed.length < 25) return;
    const timer = window.setTimeout(() => {
      void loadGeminiModelsForKey(trimmed, true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isOpen, provider, apiKey]);

  if (!isOpen) return null;

  const activePreset = AI_PROVIDER_PRESETS[provider];
  const hasSavedKey = Boolean(getStoredByokConfig()?.apiKey);

  const combinedModelOptions = (() => {
    if (provider === 'gemini' && liveGeminiModels.length > 0) {
      return liveGeminiModels;
    }
    const base = [...activePreset.modelOptions];
    const cleanCur =
      provider === 'gemini' ? sanitizeGeminiModelName(model) : model;
    if (cleanCur && !base.some((m) => m.value === cleanCur)) {
      base.unshift({ value: cleanCur, label: cleanCur });
    }
    return base;
  })();

  const handleProviderChange = (nextProvider: AiProviderId) => {
    setProvider(nextProvider);
    setModel(AI_PROVIDER_PRESETS[nextProvider].defaultModel);
    setLiveGeminiModels([]);
    // If switching away from currently saved provider, clear key input unless user wants to type the new one
    if (existing && existing.provider === nextProvider) {
      setApiKey(existing.apiKey);
    } else if (existing && apiKey === existing.apiKey) {
      setApiKey('');
    }
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setIsTesting(true);

    try {
      const result = await testAndVerifyByokKey({
        provider,
        model,
        apiKey,
      });
      const updated = getStoredByokConfig();
      const verifiedModel = result.resolvedModel || updated?.model || model;
      setModel(verifiedModel);
      setStatusMessage(
        `সফলভাবে যাচাই ও সংরক্ষিত হয়েছে (${activePreset.shortLabel} · ${verifiedModel})।`
      );
      onConfigChanged?.(updated);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'API Key যাচাই ব্যর্থ হয়েছে। অনুগ্রহ করে সঠিক Key এবং প্রোভাইডার নির্বাচন করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsTesting(false);
    }
  };

  const handleClearKey = () => {
    clearStoredByokConfig();
    setApiKey('');
    setStatusMessage('সংরক্ষিত API Key ব্রাউজার থেকে নিরাপদে মুছে ফেলা হয়েছে।');
    setErrorMessage(null);
    onConfigChanged?.(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="AI Provider ও API Key সেটিংস"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                AI প্রোভাইডার ও API Key সেটিংস (BYOK)
              </h2>
              <p className="text-[11px] text-slate-500">
                আপনার নিজস্ব API Key দিয়ে সরাসরি ব্রাউজার থেকে Gemini, ChatGPT বা Claude ব্যবহার করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
            title="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Welcome or Context Notice */}
          {contextNoticeBn ? (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{contextNoticeBn}</span>
            </div>
          ) : !hasSavedKey ? (
            <div className="p-3.5 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-200">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                <span>স্বাগতম! শুরু করতে আপনার API Key সংযুক্ত করুন</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                এই অ্যাপটি সম্পূর্ণ ব্যক্তিগত <strong>Bring Your Own Key (BYOK)</strong> মডেলে চলে।{' '}
                <strong>Google AI Studio</strong> থেকে বিনামূল্যে একটি <strong>Gemini API Key</strong> নিয়ে নিচে বসিয়ে দিন—ক্রেডিট কার্ড ছাড়াই সাথে সাথে ব্যবহার শুরু করতে পারবেন।
              </p>
            </div>
          ) : null}

          <form onSubmit={handleTestAndSave} className="space-y-4 text-xs">
            {/* AI Provider Dropdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  AI প্রোভাইডার নির্বাচন করুন
                </label>
                <select
                  value={provider}
                  onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md font-medium text-slate-900 dark:text-white"
                >
                  <option value="gemini">Google Gemini (ডিফল্ট · Free Tier)</option>
                  <option value="openai">OpenAI (ChatGPT)</option>
                  <option value="anthropic">Anthropic (Claude)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    ডিফল্ট মডেল (Model)
                  </label>
                  {provider === 'gemini' && apiKey.trim().length >= 20 && (
                    <button
                      type="button"
                      disabled={isFetchingModels}
                      onClick={() => void loadGeminiModelsForKey(apiKey, false)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                      title="আপনার Gemini Key-এর জন্য সক্রিয় মডেল তালিকা আনুন"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${isFetchingModels ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {isFetchingModels
                          ? 'লোড হচ্ছে...'
                          : liveGeminiModels.length > 0
                          ? `সক্রিয় মডেল (${liveGeminiModels.length})`
                          : 'মডেল লোড করুন'}
                      </span>
                    </button>
                  )}
                </div>
                <select
                  value={
                    provider === 'gemini' ? sanitizeGeminiModelName(model) : model
                  }
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md font-medium text-slate-900 dark:text-white"
                >
                  {combinedModelOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Password-Masked API Key Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {activePreset.shortLabel} API Key
                </label>
                {hasSavedKey && existing?.provider === provider && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <Check className="w-3 h-3" />
                    <span>সংরক্ষিত ও যাচাইকৃত</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder={activePreset.keyPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-3 pr-10 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  title={showKey ? 'Key লুকান' : 'Key দেখুন'}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  আপনার Key শুধুমাত্র আপনার ব্রাউজারের localStorage-এ সংরক্ষিত থাকে এবং সরাসরি অফিসিয়াল API-তে পাঠানো হয়।
                </span>
              </p>
            </div>

            {statusMessage && (
              <div className="p-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-2.5 text-xs font-medium text-red-900 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-md">
                {errorMessage}
              </div>
            )}

            {/* Action Buttons: Test & Save Key + Clear / Remove Key */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleClearKey}
                disabled={!hasSavedKey && !apiKey.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 hover:bg-red-100 rounded-md cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear / Remove Key</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={isTesting || !apiKey.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isTesting
                      ? 'যাচাই করা হচ্ছে...'
                      : 'Test & Save Key'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Collapsible "How to Get an API Key" Guide */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <span>কীভাবে API Key পাবেন? (How to Get an API Key)</span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showGuide && (
              <div className="p-4 space-y-4 text-xs bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                {(['gemini', 'openai', 'anthropic'] as AiProviderId[]).map((pid) => {
                  const preset = AI_PROVIDER_PRESETS[pid];
                  return (
                    <div
                      key={pid}
                      className={`p-3 rounded-lg border space-y-1.5 ${
                        pid === 'gemini'
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{preset.shortLabel}</span>
                          {preset.hasFreeTier && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-700 text-white rounded">
                              বিনামূল্যে (Free API Key)
                            </span>
                          )}
                        </span>
                        <a
                          href={preset.keyPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <span>{preset.keyPortalLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {preset.guideStepsBn.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
