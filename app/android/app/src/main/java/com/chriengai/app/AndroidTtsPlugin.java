package com.chriengai.app;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Phone's own text-to-speech engine (Google TTS – Khmer works offline once the voice is installed). */
@CapacitorPlugin(name = "AndroidTts")
public class AndroidTtsPlugin extends Plugin {
    private TextToSpeech tts;
    private final CountDownLatch ready = new CountDownLatch(1);
    private volatile int initStatus = TextToSpeech.ERROR;
    private final ConcurrentHashMap<String, PluginCall> calls = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, File> files = new ConcurrentHashMap<>();

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> { initStatus = status; ready.countDown(); });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { finish(id, null); }
            @Override public void onError(String id) { finish(id, "tts error"); }
            @Override public void onError(String id, int code) { finish(id, "tts error " + code); }
        });
    }

    private void finish(String id, String err) {
        PluginCall call = calls.remove(id);
        File f = files.remove(id);
        if (call == null) return;
        JSObject r = new JSObject();
        try {
            if (err == null && f != null && f.length() > 44) {
                byte[] b = new byte[(int) f.length()];
                try (FileInputStream in = new FileInputStream(f)) { int o = 0, n; while (o < b.length && (n = in.read(b, o, b.length - o)) > 0) o += n; }
                r.put("b64", Base64.encodeToString(b, Base64.NO_WRAP));
            } else r.put("err", err == null ? "empty" : err);
        } catch (Exception e) { r.put("err", String.valueOf(e.getMessage())); }
        if (f != null) f.delete();
        call.resolve(r);
    }

    private String prepare(String lang, boolean male) throws InterruptedException {
        if (!ready.await(8, TimeUnit.SECONDS) || initStatus != TextToSpeech.SUCCESS) return "no_engine";
        Locale loc = Locale.forLanguageTag(lang == null ? "km-KH" : lang);
        int res = tts.setLanguage(loc);
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) return "no_khmer";
        try { // prefer a male / female Khmer voice when the engine offers several
            Voice best = null;
            for (Voice v : tts.getVoices()) {
                if (!v.getLocale().getLanguage().equals(loc.getLanguage())) continue;
                if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) continue;
                String n = v.getName().toLowerCase(Locale.ROOT);
                boolean isMale = n.contains("male") && !n.contains("female") || n.contains("-x-kmm") || n.contains("#male");
                if (best == null || isMale == male) best = v;
                if (isMale == male) break;
            }
            if (best != null) tts.setVoice(best);
        } catch (Exception ignored) {}
        return null;
    }

    @PluginMethod
    public void check(PluginCall call) {
        try {
            String err = prepare(call.getString("lang", "km-KH"), false);
            JSObject r = new JSObject(); r.put("ok", err == null); if (err != null) r.put("err", err); call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void synth(PluginCall call) {
        String text = call.getString("text", "");
        try {
            String err = prepare(call.getString("lang", "km-KH"), Boolean.TRUE.equals(call.getBoolean("male", false)));
            if (err != null) { JSObject r = new JSObject(); r.put("err", err); call.resolve(r); return; }
            tts.setPitch(call.getFloat("pitch", 1f));
            tts.setSpeechRate(call.getFloat("rate", 1f));
            String id = UUID.randomUUID().toString();
            File f = new File(getContext().getCacheDir(), "tts_" + id + ".wav");
            calls.put(id, call); files.put(id, f);
            Bundle p = new Bundle(); p.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, id);
            if (tts.synthesizeToFile(text, p, f, id) != TextToSpeech.SUCCESS) finish(id, "synth failed");
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            android.content.Intent i = new android.content.Intent("com.android.settings.TTS_SETTINGS");
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            try {
                android.content.Intent i = new android.content.Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
                i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() { if (tts != null) tts.shutdown(); }
}
