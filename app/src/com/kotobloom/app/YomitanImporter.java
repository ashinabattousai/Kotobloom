package com.kotobloom.app;

import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.util.JsonReader;
import android.util.JsonToken;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Reads each bank one entry at a time. The caller owns the import transaction. */
final class YomitanImporter {
    static final class Summary {
        String title = "";
        String revision = "";
        int format;
        String frequencyMode = "rank-based";
        int terms;
        int metadata;
    }

    private YomitanImporter() {}

    static Summary read(SQLiteDatabase db, long id, InputStream input) throws IOException {
        Summary summary = new Summary();
        try (ZipInputStream zip = new ZipInputStream(input);
             SQLiteStatement term = db.compileStatement("INSERT INTO terms VALUES (?,?,?,?,?,?,?,?)");
             SQLiteStatement meta = db.compileStatement("INSERT INTO metadata VALUES (?,?,?,?,?)")) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null; zip.closeEntry()) {
                if (Thread.currentThread().isInterrupted()) throw new IOException("词典导入已中断。");
                String name = entry.getName();
                if (entry.isDirectory()) continue;
                boolean index = name.equals("index.json");
                boolean terms = name.matches("term_bank_[0-9]+\\.json");
                boolean metadata = name.matches("term_meta_bank_[0-9]+\\.json");
                if (!index && !terms && !metadata) continue;
                // Closing the reader must not close the shared ZIP stream.
                try (JsonReader reader = new JsonReader(new InputStreamReader(
                        new FilterInputStream(zip) { @Override public void close() {} },
                        StandardCharsets.UTF_8))) {
                    if (index) {
                        readIndex(reader, summary);
                    } else {
                        reader.beginArray();
                        while (reader.hasNext()) {
                            if (Thread.currentThread().isInterrupted()) throw new IOException("词典导入已中断。");
                            if (terms) {
                                if (readTerm(reader, term, id)) summary.terms++;
                            } else if (readMetadata(reader, meta, id)) {
                                summary.metadata++;
                            }
                        }
                        reader.endArray();
                    }
                    if (reader.peek() != JsonToken.END_DOCUMENT) throw new IOException("词典 JSON 无效。");
                }
            }
        }
        if (summary.title.isEmpty() || summary.format != 3 || summary.terms + summary.metadata == 0)
            throw new IOException("请选择含词条、音高或词频的 Yomitan 格式 3 词典 ZIP。");
        return summary;
    }

    private static void readIndex(JsonReader reader, Summary summary) throws IOException {
        reader.beginObject();
        while (reader.hasNext()) {
            switch (reader.nextName()) {
                case "title": summary.title = limit(reader.nextString().trim(), 160); break;
                case "revision": summary.revision = limit(reader.nextString(), 80); break;
                case "format": summary.format = reader.nextInt(); break;
                case "version":
                    int version = reader.nextInt();
                    if (summary.format == 0) summary.format = version;
                    break;
                case "frequencyMode":
                    if ("occurrence-based".equals(reader.nextString())) summary.frequencyMode = "occurrence-based";
                    break;
                default: reader.skipValue();
            }
        }
        reader.endObject();
    }

    private static boolean readTerm(JsonReader reader, SQLiteStatement insert, long dictionary) throws IOException {
        reader.beginArray();
        String word = reader.nextString();
        String reading = reader.nextString();
        if (reader.peek() == JsonToken.NULL) reader.nextNull(); else reader.skipValue(); // definition tags
        String rules = reader.nextString();
        long score = reader.nextLong();
        StringBuilder definition = new StringBuilder();
        readText(reader, definition, 0);
        while (reader.hasNext()) reader.skipValue();
        reader.endArray();
        if (word.isEmpty() || word.length() > 160 || definition.toString().trim().isEmpty()) return false;
        insert.bindLong(1, dictionary);
        insert.bindString(2, UserDictionaryStore.normalize(word));
        insert.bindString(3, word);
        insert.bindString(4, limit(reading, 160));
        insert.bindString(5, UserDictionaryStore.normalize(limit(reading, 160)));
        insert.bindString(6, limit(rules, 120));
        insert.bindLong(7, score);
        insert.bindString(8, definition.toString().trim());
        insert.executeInsert();
        return true;
    }

    private static boolean readMetadata(JsonReader reader, SQLiteStatement insert, long dictionary) throws IOException {
        reader.beginArray();
        String word = UserDictionaryStore.normalize(limit(reader.nextString(), 160));
        String type = reader.nextString();
        String reading = "";
        Object value = null;
        if (type.equals("freq")) {
            if (reader.peek() == JsonToken.BEGIN_OBJECT) {
                reader.beginObject();
                while (reader.hasNext()) {
                    switch (reader.nextName()) {
                        case "reading": reading = reader.nextString(); break;
                        case "frequency": value = frequency(reader); break;
                        default: reader.skipValue();
                    }
                }
                reader.endObject();
            } else {
                value = frequency(reader);
            }
        } else if (type.equals("pitch") && reader.peek() == JsonToken.BEGIN_OBJECT) {
            reader.beginObject();
            while (reader.hasNext()) {
                switch (reader.nextName()) {
                    case "reading": reading = reader.nextString(); break;
                    case "pitches": value = pitches(reader); break;
                    default: reader.skipValue();
                }
            }
            reader.endObject();
        } else {
            reader.skipValue();
        }
        while (reader.hasNext()) reader.skipValue();
        reader.endArray();
        if (word.isEmpty() || value == null) return false;
        insert.bindLong(1, dictionary);
        insert.bindString(2, word);
        insert.bindString(3, UserDictionaryStore.normalize(limit(reading, 160)));
        insert.bindString(4, type);
        insert.bindString(5, value.toString());
        insert.executeInsert();
        return true;
    }

    private static Double frequency(JsonReader reader) throws IOException {
        if (reader.peek() == JsonToken.BEGIN_OBJECT) {
            Double result = null;
            reader.beginObject();
            while (reader.hasNext()) {
                if (reader.nextName().equals("value")) result = frequency(reader);
                else reader.skipValue();
            }
            reader.endObject();
            return result;
        }
        if (reader.peek() == JsonToken.NUMBER || reader.peek() == JsonToken.STRING) {
            try {
                double count = Double.parseDouble(reader.nextString());
                return Double.isFinite(count) && count >= 0 ? count : null;
            } catch (NumberFormatException ignored) { return null; }
        }
        reader.skipValue();
        return null;
    }

    private static String pitches(JsonReader reader) throws IOException {
        List<String> positions = new ArrayList<>();
        reader.beginArray();
        while (reader.hasNext()) {
            reader.beginObject();
            while (reader.hasNext()) {
                if (reader.nextName().equals("position")) {
                    int position = reader.nextInt();
                    if (position >= 0 && position <= 100 && positions.size() < 20) positions.add(String.valueOf(position));
                } else reader.skipValue();
            }
            reader.endObject();
        }
        reader.endArray();
        return positions.isEmpty() ? null : String.join(",", positions);
    }

    private static void readText(JsonReader reader, StringBuilder result, int depth) throws IOException {
        if (depth > 24 || result.length() >= 4000) {
            reader.skipValue();
            return;
        }
        switch (reader.peek()) {
            case STRING:
                String text = reader.nextString();
                result.append(limit(text, 4000 - result.length()));
                break;
            case BEGIN_ARRAY:
                reader.beginArray();
                while (reader.hasNext()) {
                    if (depth == 0 && result.length() > 0 && result.length() < 4000) result.append('\n');
                    readText(reader, result, depth + 1);
                }
                reader.endArray();
                break;
            case BEGIN_OBJECT:
                reader.beginObject();
                while (reader.hasNext()) {
                    String field = reader.nextName();
                    if (field.equals("content") || field.equals("text")) readText(reader, result, depth + 1);
                    else reader.skipValue();
                }
                reader.endObject();
                break;
            default: reader.skipValue();
        }
    }

    private static String limit(String text, int length) {
        return text.substring(0, Math.min(text.length(), length));
    }
}
