package com.kotobloom.app;

import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Locale;
import java.util.Set;

/** Selects an actual voice in the requested study language before speaking. */
final class StudyVoice {
    private StudyVoice() {}

    static boolean isStudyLanguage(String code) {
        return "ja".equals(code) || "en".equals(code);
    }

    private static boolean matches(Voice voice, Locale locale, boolean allowNetwork) {
        if (voice==null||voice.getLocale()==null
                ||!locale.getLanguage().equals(voice.getLocale().getLanguage())) return false;
        Set<String> features=voice.getFeatures();
        if (features!=null&&features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) return false;
        // Google marks its automatic language alias as local even when it dispatches to a network voice.
        return allowNetwork||(!voice.isNetworkConnectionRequired()
                &&(features==null||!features.contains("legacySetLanguageVoice")));
    }

    static boolean select(TextToSpeech engine, Locale locale) {
        return select(engine, locale, true);
    }

    static boolean select(TextToSpeech engine, Locale locale, boolean allowNetwork) {
        int support = engine.setLanguage(locale);
        Set<Voice> installed = engine.getVoices();
        if (installed != null) {
            ArrayList<Voice> choices = new ArrayList<>();
            for (Voice voice : installed) if (matches(voice, locale, allowNetwork)) choices.add(voice);
            choices.sort(Comparator.comparing((Voice voice) -> locale.equals(voice.getLocale())).reversed()
                    .thenComparing(Comparator.comparing(Voice::isNetworkConnectionRequired).reversed())
                    .thenComparing(Comparator.comparingInt(Voice::getQuality).reversed()));
            for (Voice choice : choices) {
                if (engine.setVoice(choice) != TextToSpeech.SUCCESS) continue;
                Voice selected = engine.getVoice();
                if (matches(selected, locale, allowNetwork) && choice.getName().equals(selected.getName())) return true;
            }
            if (!choices.isEmpty()) return false;
        }
        return support >= TextToSpeech.LANG_AVAILABLE && matches(engine.getVoice(), locale, allowNetwork);
    }
}
