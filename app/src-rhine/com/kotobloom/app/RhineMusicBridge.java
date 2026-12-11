package com.kotobloom.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.util.LruCache;
import org.json.JSONArray;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Supplies Kotobloom records to the embedded Qt scene and its existing audio engine. */
final class RhineMusicBridge implements Closeable {
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d{1,18})-(\\d{0,18})");
    private final Context context;
    private final MusicLibraryBridge library;
    private final MusicCatalog catalog;
    private final MusicSource source;
    private final MusicMediaCache cache;
    private final ServerSocket listener;
    private final String key = UUID.randomUUID().toString();
    private final ExecutorService workers = new ThreadPoolExecutor(4, 4, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(12));
    private final Set<Socket> clients = Collections.synchronizedSet(new HashSet<>());
    private final LruCache<String, MusicPluginTracks.Stream> streams = new LruCache<>(4);
    private String requested = "";
    private long revision;

    RhineMusicBridge(Context context, MusicLibraryBridge library) throws IOException {
        this.context = context.getApplicationContext();
        this.library = library;
        catalog = new MusicCatalog(context);
        source = new MusicSource(context);
        cache = new MusicMediaCache(context);
        listener = new ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"));
        new Thread(this::serve, "rhine-library").start();
    }

    String endpoint() { return "http://127.0.0.1:" + listener.getLocalPort() + "/" + key; }

    synchronized void select(String id) {
        if (!MusicCatalog.validId(id)) return;
        requested = id;
        revision++;
    }

    private synchronized byte[] snapshot() throws Exception {
        JSONArray songs = new JSONArray();
        for (MusicCatalog.Song song : catalog.list()) {
            if (!SirenMusic.owns(song)) songs.put(song.json());
        }
        return new JSONObject().put("songs", songs).put("selected", requested)
                .put("revision", revision).toString().getBytes(StandardCharsets.UTF_8);
    }

    private void serve() {
        while (!listener.isClosed()) {
            try {
                Socket socket = listener.accept();
                clients.add(socket);
                try { workers.execute(() -> handle(socket)); }
                catch (RejectedExecutionException busy) { release(socket); }
            } catch (IOException stopped) { return; }
        }
    }

    private void release(Socket socket) {
        clients.remove(socket);
        try { socket.close(); } catch (IOException ignored) { }
    }

    private void handle(Socket socket) {
        try {
            socket.setSoTimeout(5000);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = new BufferedOutputStream(socket.getOutputStream());
            String[] request = line(in).split(" ");
            if (request.length != 3 || !(request[0].equals("GET") || request[0].equals("HEAD"))) return;
            boolean head = request[0].equals("HEAD");
            String range = "";
            for (int count = 0; ; count++) {
                if (count == 36) return;
                String header = line(in);
                if (header.isEmpty()) break;
                if (header.regionMatches(true, 0, "Range:", 0, 6)) range = header.substring(6).trim();
            }
            String path = request[1].split("\\?", 2)[0];
            if (path.equals("/" + key + "/catalog")) {
                bytes(out, "application/json", snapshot(), head);
                return;
            }
            String[] parts = path.split("/");
            if (parts.length != 4 || !key.equals(parts[1]) || !MusicCatalog.validId(parts[3])) {
                empty(out, "404 Not Found");
                return;
            }
            MusicCatalog.Song song = null;
            for (MusicCatalog.Song candidate : catalog.list()) {
                if (parts[3].equals(candidate.id)) { song = candidate; break; }
            }
            if (song == null || SirenMusic.owns(song)) { empty(out, "404 Not Found"); return; }
            switch (parts[2]) {
                case "audio": audio(out, song, range, head); break;
                case "cover": cover(out, song, head); break;
                case "lyrics":
                    CompletableFuture<String> lyrics = new CompletableFuture<>();
                    library.roomLyrics(song.id, lyrics::complete);
                    bytes(out, "text/plain; charset=utf-8",
                            lyrics.get(12, TimeUnit.SECONDS).getBytes(StandardCharsets.UTF_8), head);
                    break;
                default: empty(out, "404 Not Found");
            }
        } catch (Exception ignored) {
            // Closing aborts the transfer. A later request resolves the track again.
        } finally { release(socket); }
    }

    private void cover(OutputStream out, MusicCatalog.Song song, boolean head) throws Exception {
        try (InputStream image = song.kind.equals("local") ? catalog.openCover(song.id) : library.rhineCover(song.id)) {
            bytes(out, "image/jpeg", MusicSource.bytes(image, 1024 * 1024), head);
        } catch (FileNotFoundException missing) { empty(out, "404 Not Found"); }
    }

    private void audio(OutputStream out, MusicCatalog.Song song, String range, boolean head) throws Exception {
        if (!range.isEmpty() && !RANGE.matcher(range).matches()) {
            empty(out, "416 Range Not Satisfiable");
            return;
        }
        FileInputStream cached;
        try { cached = cache.open(song.id, "audio"); }
        catch (FileNotFoundException missing) { cached = null; }
        if (cached != null) {
            try (FileInputStream file = cached) { file(out, file, file.getChannel().size(), range, head); }
            return;
        }
        if (song.kind.equals("local")) {
            try (AssetFileDescriptor asset = context.getContentResolver().openAssetFileDescriptor(song.uri, "r")) {
                if (asset == null) { empty(out, "404 Not Found"); return; }
                try (FileInputStream file = asset.createInputStream()) {
                    file(out, file, asset.getLength(), range, head);
                }
            }
            return;
        }
        remote(out, song, range, head);
    }

    private void remote(OutputStream out, MusicCatalog.Song song, String range, boolean head) throws Exception {
        HttpsURLConnection link;
        try {
            if (song.kind.equals("plugin")) {
                MusicPluginTracks.Stream stream = streams.get(song.id);
                if (stream == null) {
                    stream = MusicPluginTracks.resolve(context, song);
                    streams.put(song.id, stream);
                }
                link = stream.connect(range.isEmpty() ? null : range);
            } else link = connect(source.audio(song), range);
        } catch (Exception failure) {
            URL fallback = song.kind.equals("plugin") ? MusicPluginTracks.fallback(context, song) : null;
            if (fallback == null) { empty(out, "502 Bad Gateway"); return; }
            link = connect(fallback, range);
        }
        try {
            int status = link.getResponseCode();
            if (status != 200 && status != 206) {
                streams.remove(song.id);
                empty(out, status == 416 ? "416 Range Not Satisfiable" : "502 Bad Gateway");
                return;
            }
            String type = link.getContentType();
            String contentRange = link.getHeaderField("Content-Range");
            headers(out, status == 206 ? "206 Partial Content" : "200 OK",
                    type != null && (type.startsWith("audio/") || type.startsWith("video/mp4"))
                            ? type : "application/octet-stream",
                    link.getContentLengthLong(), contentRange);
            if (!head) {
                try (InputStream input = link.getInputStream()) { copy(input, out, link.getContentLengthLong()); }
            }
            out.flush();
        } finally { link.disconnect(); }
    }

    private static HttpsURLConnection connect(URL url, String range) throws IOException {
        HttpsURLConnection link = MusicSource.connect(url);
        if (!range.isEmpty()) link.setRequestProperty("Range", range);
        return link;
    }

    private static void file(OutputStream out, FileInputStream file, long size, String range, boolean head)
            throws IOException {
        long first = 0, end = size - 1;
        boolean partial = !range.isEmpty() && size >= 0;
        if (partial) {
            Matcher match = RANGE.matcher(range);
            if (!match.matches()) { empty(out, "416 Range Not Satisfiable"); return; }
            first = Long.parseLong(match.group(1));
            if (!match.group(2).isEmpty()) end = Math.min(end, Long.parseLong(match.group(2)));
            if (first > end) { empty(out, "416 Range Not Satisfiable"); return; }
            file.getChannel().position(file.getChannel().position() + first);
        }
        long length = size < 0 ? -1 : end - first + 1;
        headers(out, partial ? "206 Partial Content" : "200 OK", "application/octet-stream", length,
                partial ? "bytes " + first + "-" + end + "/" + size : null);
        if (!head) copy(file, out, length);
        out.flush();
    }

    private static void copy(InputStream in, OutputStream out, long length) throws IOException {
        byte[] buffer = new byte[32 * 1024];
        while (length != 0) {
            int n = in.read(buffer, 0, length < 0 ? buffer.length : (int)Math.min(length, buffer.length));
            if (n < 0) break;
            out.write(buffer, 0, n);
            if (length > 0) length -= n;
        }
    }

    private static String line(InputStream input) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (int i = 0; i < 4096; i++) {
            int c = input.read();
            if (c < 0) throw new EOFException();
            if (c == '\n') return out.toString("US-ASCII").trim();
            out.write(c);
        }
        throw new IOException("HTTP line too long");
    }

    private static void empty(OutputStream out, String status) throws IOException {
        headers(out, status, "text/plain", 0, null);
        out.flush();
    }

    private static void bytes(OutputStream out, String type, byte[] data, boolean head) throws IOException {
        headers(out, "200 OK", type, data.length, null);
        if (!head) out.write(data);
        out.flush();
    }

    private static void headers(OutputStream out, String status, String type, long length, String range)
            throws IOException {
        String fields = "HTTP/1.1 " + status + "\r\nContent-Type: " + type
                + "\r\nConnection: close\r\nCache-Control: no-store\r\nAccept-Ranges: bytes\r\n";
        if (length >= 0) fields += "Content-Length: " + length + "\r\n";
        if (range != null) fields += "Content-Range: " + range + "\r\n";
        out.write((fields + "\r\n").getBytes(StandardCharsets.US_ASCII));
    }

    @Override public void close() {
        try { listener.close(); } catch (IOException ignored) { }
        workers.shutdownNow();
        synchronized (clients) {
            for (Socket socket : clients) try { socket.close(); } catch (IOException ignored) { }
            clients.clear();
        }
    }
}
