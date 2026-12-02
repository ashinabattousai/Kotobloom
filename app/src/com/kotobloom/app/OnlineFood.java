package com.kotobloom.app;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import javax.net.ssl.SSLException;
import java.nio.charset.StandardCharsets;

final class OnlineFood {
    private static final int MAX_RESPONSE = 760 * 1024;

    static JSONObject request(String token, String address, String version) {
        JSONObject response = new JSONObject();
        HttpURLConnection connection = null;
        try {
            response.put("token", token);
            URI url = new URI(address);
            if (!allowed(url)) return failure(response, "forbidden-host");
            connection = (HttpURLConnection) url.toURL().openConnection();
            connection.setRequestMethod("GET");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(10000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "Kotobloom/" + version
                    + " (Android; https://github.com/ashinabattousai/Kotobloom/issues)");
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                response.put("status", status);
                response.put("kind", "http");
                String retry = connection.getHeaderField("Retry-After");
                if (retry != null && retry.matches("[0-9]{1,8}")) response.put("retryAfter", Integer.parseInt(retry));
                return response;
            }
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream data = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int read; (read = input.read(buffer)) != -1; ) {
                    if (read > MAX_RESPONSE - data.size()) return failure(response, "too-large");
                    data.write(buffer, 0, read);
                }
                response.put("data", new JSONObject(new String(data.toByteArray(), StandardCharsets.UTF_8)));
            }
        } catch (URISyntaxException | IllegalArgumentException error) {
            return failure(response, "forbidden-host");
        } catch (SocketTimeoutException error) {
            return failure(response, "timeout");
        } catch (UnknownHostException error) {
            return failure(response, "dns");
        } catch (SSLException error) {
            return failure(response, "tls");
        } catch (JSONException error) {
            return failure(response, "parse");
        } catch (java.io.IOException error) {
            return failure(response, "network");
        } finally {
            if (connection != null) connection.disconnect();
        }
        return response;
    }

    private static JSONObject failure(JSONObject response, String kind) {
        try { return response.put("status", 0).put("kind", kind); }
        catch (JSONException impossible) { throw new IllegalStateException(impossible); }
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
