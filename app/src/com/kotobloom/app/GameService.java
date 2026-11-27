package com.kotobloom.app;

import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.net.URI;
import java.io.*;
import java.nio.charset.StandardCharsets;

final class GameService {
    static String origin(String input) throws Exception {
        URI uri = new URI(input.trim()).normalize();
        String path = uri.getPath();
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null ||
                uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null ||
                !(path.isEmpty() || path.equals("/"))) throw new IOException();
        return "https://" + uri.getRawAuthority();
    }

    static JSONObject request(JSONObject config, String action, String body) throws Exception {
        if (!action.matches("(steam|miyoushe)/(sync|start|poll|cancel|unlink|achievements|achievement-summary|cover)") || body.length() > 512)
            throw new IOException();
        HttpsURLConnection connection = (HttpsURLConnection)new URI(origin(config.getString("url"))
                + "/game/" + action).toURL().openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(45000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization", "Bearer " + config.getString("token"));
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
            int code = connection.getResponseCode();
            boolean ok = code >= 200 && code < 300;
            try (InputStream in = ok ? connection.getInputStream() : connection.getErrorStream()) {
                if (in == null) throw new IOException();
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                for (int n; (n = in.read(buffer)) >= 0;) {
                    if (bytes.size() + n > 8*1024*1024) throw new IOException();
                    bytes.write(buffer, 0, n);
                }
                JSONObject value = new JSONObject(bytes.toString("UTF-8"));
                if (!ok) return new JSONObject().put("error", value.optString("detail", "同步服务返回错误。")).put("code", code);
                return value;
            }
        } finally { connection.disconnect(); }
    }
}
