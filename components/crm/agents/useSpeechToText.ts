"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecognitionResult = { 0: { transcript: string }; isFinal: boolean };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Permite el acceso al micrófono para dictar.",
  "service-not-allowed": "Permite el micrófono y activa el Dictado en Ajustes del Sistema > Teclado.",
  "no-speech": "No se escuchó nada. Intenta de nuevo.",
  "audio-capture": "No se encontró un micrófono.",
  network: "Sin conexión con el servicio de voz.",
};

/** Dictado por voz con la Web Speech API. `onText` recibe el texto acumulado de la sesión de dictado. */
export function useSpeechToText(onText: (text: string) => void, onSilence?: () => void, lang = "es-MX", silenceMs = 3000) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const onSilenceRef = useRef(onSilence);
  onSilenceRef.current = onSilence;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    setSupported(getCtor() !== null);
    return () => {
      clearTimer();
      recRef.current?.abort();
    };
  }, []);

  const stop = useCallback(() => {
    clearTimer();
    recRef.current?.stop();
  }, []);

  /** Cancela la sesión y descarta cualquier resultado que llegue después. */
  const abort = useCallback(() => {
    clearTimer();
    const rec = recRef.current;
    recRef.current = null;
    setListening(false);
    rec?.abort();
  }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor || recRef.current) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    const armSilence = () => {
      clearTimer();
      timerRef.current = setTimeout(() => {
        if (recRef.current !== rec) return;
        onSilenceRef.current?.();
      }, silenceMs);
    };
    rec.onresult = (e) => {
      if (recRef.current !== rec) return;
      armSilence();
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      onTextRef.current(text);
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? "No se pudo usar el dictado por voz.");
    };
    rec.onend = () => {
      if (recRef.current !== rec) return;
      clearTimer();
      recRef.current = null;
      setListening(false);
    };
    recRef.current = rec;
    setError(null);
    setListening(true);
    try {
      rec.start();
      armSilence();
    } catch {
      recRef.current = null;
      setListening(false);
    }
  }, [lang, silenceMs]);

  return { supported, listening, error, start, stop, abort };
}
