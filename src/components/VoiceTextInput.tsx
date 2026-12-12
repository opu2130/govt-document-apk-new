import React, { useState, useRef } from 'react';
import { Mic, Square, RotateCcw, Trash2, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { transcribeBengaliAudio } from '../services/aiService';

interface VoiceTextInputProps {
  label: string;
  sublabel?: string;
  value: string;
  onChange: (newVal: string) => void;
  placeholder?: string;
  rows?: number;
  multiline?: boolean;
  contextHint?: string;
  voiceMode?: 'browser_with_gemini_fallback' | 'gemini_multimodal_only';
  onAiExtract?: (text: string) => Promise<void>;
  aiExtractLabel?: string;
  originalTranscript?: string;
  onTranscriptSaved?: (transcript: string) => void;
  required?: boolean;
}

export const VoiceTextInput: React.FC<VoiceTextInputProps> = ({
  label,
  sublabel,
  value,
  onChange,
  placeholder,
  rows = 3,
  multiline = true,
  contextHint,
  voiceMode = 'browser_with_gemini_fallback',
  onAiExtract,
  aiExtractLabel = 'এআই দিয়ে তথ্য সাজান',
  originalTranscript,
  onTranscriptSaved,
  required,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [recordingEngineLabel, setRecordingEngineLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const startGeminiMediaRecording = async () => {
    try {
      setErrorMsg(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 100) {
          setIsRecording(false);
          return;
        }
        setIsTranscribing(true);
        try {
          const reader = new FileReader();
          const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const res = reader.result as string;
              const base64 = res.split(',')[1] || '';
              resolve(base64);
            };
            reader.onerror = reject;
          });
          reader.readAsDataURL(blob);
          const base64Audio = await base64Promise;

          const transcript = await transcribeBengaliAudio(
            base64Audio,
            blob.type || 'audio/webm',
            contextHint || label
          );
          if (transcript) {
            const combined = value ? `${value.trim()} ${transcript}` : transcript;
            onChange(combined);
            if (onTranscriptSaved) onTranscriptSaved(transcript);
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          setErrorMsg(msg);
        } finally {
          setIsTranscribing(false);
          setIsRecording(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingEngineLabel('Gemini ক্লাউড অডিও ট্রান্সক্রিপশন সক্রিয়');
    } catch (err: unknown) {
      setIsRecording(false);
      setErrorMsg(
        'মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি বা ডিভাইসে মাইক্রোফোন সচল নেই। অনুগ্রহ করে ব্রাউজারের মাইক্রোফোন পারমিশন চেক করুন অথবা সরাসরি টাইপ করুন।'
      );
      console.error('Microphone error:', err);
    }
  };

  const startVoiceCapture = async () => {
    setErrorMsg(null);

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (voiceMode === 'browser_with_gemini_fallback' && SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = 'bn-BD';
        recognition.continuous = true;
        recognition.interimResults = false;

        recognition.onstart = () => {
          setIsRecording(true);
          setRecordingEngineLabel('ব্রাউজার বাংলা ভয়েস রিকগনিশন সক্রিয় (bn-BD)');
        };

        recognition.onresult = (event: any) => {
          let newTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              newTranscript += event.results[i][0].transcript + ' ';
            }
          }
          if (newTranscript.trim()) {
            const updated = value
              ? `${value.trim()} ${newTranscript.trim()}`
              : newTranscript.trim();
            onChange(updated);
            if (onTranscriptSaved) onTranscriptSaved(newTranscript.trim());
          }
        };

        recognition.onerror = (event: any) => {
          console.warn('Browser SpeechRecognition error, switching/notifying:', event.error);
          if (event.error === 'not-allowed') {
            setErrorMsg('মাইক্রোফোন ব্যবহারের অনুমতি দেওয়া হয়নি।');
            setIsRecording(false);
          } else if (event.error === 'network' || event.error === 'service-not-allowed') {
            // Fallback to Gemini MediaRecorder
            recognition.stop();
            startGeminiMediaRecording();
          }
        };

        recognition.onend = () => {
          setIsRecording(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
        return;
      } catch {
        // Fallback to MediaRecorder + Gemini
        await startGeminiMediaRecording();
        return;
      }
    }

    await startGeminiMediaRecording();
  };

  const stopVoiceCapture = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
  };

  const handleReRecord = () => {
    stopVoiceCapture();
    onChange('');
    setTimeout(() => {
      startVoiceCapture();
    }, 150);
  };

  const handleAiExtractClick = async () => {
    if (!onAiExtract || !value.trim()) return;
    setErrorMsg(null);
    setIsExtracting(true);
    try {
      await onAiExtract(value);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
            {label} {required && <span className="text-red-600">*</span>}
          </label>
          {sublabel && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{sublabel}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!isRecording ? (
            <button
              type="button"
              onClick={startVoiceCapture}
              disabled={isTranscribing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="বাংলায় ভয়েস ইনপুট দিন"
            >
              {isTranscribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>{isTranscribing ? 'ট্রান্সক্রাইব হচ্ছে...' : 'কথা বলুন'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopVoiceCapture}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>থামুন</span>
            </button>
          )}

          {value && (
            <>
              <button
                type="button"
                onClick={handleReRecord}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="পুনরায় রেকর্ড করুন"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">পুনরায়</span>
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md hover:text-red-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="মুছে ফেলুন"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {onAiExtract && value.trim() && (
            <button
              type="button"
              onClick={handleAiExtractClick}
              disabled={isExtracting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-emerald-700 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExtracting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{aiExtractLabel}</span>
            </button>
          )}
        </div>
      </div>

      {isRecording && (
        <div className="px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-md flex items-center justify-between">
          <span>মাইক্রোফোন চালু আছে — স্বাভাবিক বাংলায় আপনার নির্দেশনা বলুন...</span>
          <span className="text-[11px] text-amber-700 dark:text-amber-300">{recordingEngineLabel}</span>
        </div>
      )}

      {multiline ? (
        <textarea
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      )}

      {originalTranscript && (
        <div className="text-xs text-slate-500 dark:text-slate-400">
          <span>মূল ভয়েস ট্রান্সক্রিপ্ট: &ldquo;{originalTranscript}&rdquo;</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-md">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {onAiExtract && value.trim() && (
            <button
              type="button"
              disabled={isExtracting}
              onClick={handleAiExtractClick}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>পুনরায় চেষ্টা করুন</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
