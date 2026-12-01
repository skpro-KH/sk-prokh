package com.chriengai.app;

import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Opens the Microsoft read-aloud WebSocket from the phone (custom Origin / User-Agent headers, which a WebView cannot set). */
@CapacitorPlugin(name = "EdgeTts")
public class EdgeTtsPlugin extends Plugin {
    private final OkHttpClient client = new OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(40, TimeUnit.SECONDS)
            .build();

    @PluginMethod
    public void speak(final PluginCall call) {
        final String url = call.getString("url");
        final JSObject headers = call.getObject("headers", new JSObject());
        final JSArray msgs = call.getArray("msgs", new JSArray());
        if (url == null) { call.reject("no url"); return; }

        Request.Builder rb = new Request.Builder().url(url);
        Iterator<String> keys = headers.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            rb.header(k, headers.optString(k));
        }
        final ByteArrayOutputStream audio = new ByteArrayOutputStream();
        final AtomicBoolean done = new AtomicBoolean(false);

        client.newWebSocket(rb.build(), new WebSocketListener() {
            private void finish(WebSocket ws, String err, int status, String date) {
                if (!done.compareAndSet(false, true)) return;
                try { if (ws != null) ws.close(1000, null); } catch (Exception ignored) {}
                JSObject r = new JSObject();
                if (err == null && audio.size() > 0) {
                    r.put("b64", Base64.encodeToString(audio.toByteArray(), Base64.NO_WRAP));
                } else {
                    r.put("err", err == null ? "no audio" : err);
                    if (status > 0) r.put("status", status);
                    if (date != null) r.put("date", date);
                }
                call.resolve(r);
            }

            @Override public void onOpen(WebSocket ws, Response response) {
                try {
                    for (int i = 0; i < msgs.length(); i++) ws.send(msgs.getString(i));
                } catch (Exception e) { finish(ws, e.getMessage(), 0, null); }
            }

            @Override public void onMessage(WebSocket ws, String text) {
                if (text.contains("Path:turn.end")) finish(ws, null, 0, null);
            }

            @Override public void onMessage(WebSocket ws, ByteString bytes) {
                byte[] b = bytes.toByteArray();
                if (b.length < 2) return;
                int hl = ((b[0] & 0xff) << 8) | (b[1] & 0xff);
                if (b.length < 2 + hl) return;
                String head = new String(b, 2, hl, StandardCharsets.UTF_8);
                if (head.contains("Path:audio") && b.length > 2 + hl) audio.write(b, 2 + hl, b.length - 2 - hl);
            }

            @Override public void onClosed(WebSocket ws, int code, String reason) {
                finish(ws, audio.size() > 0 ? null : "closed " + code, 0, null);
            }

            @Override public void onFailure(WebSocket ws, Throwable t, Response response) {
                int status = response != null ? response.code() : 0;
                String date = response != null ? response.header("Date") : null;
                finish(ws, audio.size() > 0 ? null : String.valueOf(t.getMessage()), status, date);
            }
        });
    }
}
