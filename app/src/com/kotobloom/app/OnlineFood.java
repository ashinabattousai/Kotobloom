package com.kotobloom.app;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;

final class OnlineFood {
    private static final String USER_AGENT = "Kotobloom/0.10.0 (https://github.com/ashinabattousai/Kotobloom)";
    private static final int MAX_RESPONSE = 760 * 1024;

    static JSONObject request(String token, String address) {
        JSONObject response = new JSONObject();
        HttpURLConnection connection = null;
        try {
            response.put("token", token);
            URI url = new URI(address);
            if (!allowed(url)) throw new IllegalArgumentException("Unexpected food database source");
            connection = (HttpURLConnection) url.toURL().openConnection();
            connection.setRequestMethod("GET");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(10000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", USER_AGENT);
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                response.put("status", status);
                return response;
            }
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream data = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int read; (read = input.read(buffer)) != -1; ) {
                    if (read > MAX_RESPONSE - data.size()) throw new IllegalStateException("Response too large");
                    data.write(buffer, 0, read);
                }
                response.put("data", new JSONObject(new String(data.toByteArray(), StandardCharsets.UTF_8)));
            }
        } catch (Exception ignored) {
            try { response.put("status", 0); } catch (Exception ignoredJson) {}
        } finally {
            if (connection != null) connection.disconnect();
        }
        return response;
    }

    static boolean allowed(URI url) {
        if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getPort() != -1
                || url.getRawUserInfo() != null || url.getRawFragment() != null
                || url.getRawQuery() == null || url.toASCIIString().length() > 2400) return false;
        String path = url.getRawPath();
        switch (url.getHost()) {
            case "search.openfoodfacts.org": return "/search".equals(path);
            case "world.openfoodfacts.org": return path.matches("/api/v2/product/[0-9]{4,24}\\.json");
            case "api.nal.usda.gov": return "/fdc/v1/foods/search".equals(path);
            default: return false;
        }
    }

    private OnlineFood() {}
}
