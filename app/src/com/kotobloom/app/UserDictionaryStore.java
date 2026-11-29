package com.kotobloom.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.io.InputStream;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

final class UserDictionaryStore extends SQLiteOpenHelper {
    private static UserDictionaryStore instance;

    static synchronized UserDictionaryStore get(Context context) {
        if (instance == null) instance = new UserDictionaryStore(context.getApplicationContext());
        return instance;
    }

    private UserDictionaryStore(Context context) {
        super(context, new java.io.File(context.getFilesDir(), "dictionaries/user-dictionaries.sqlite").getPath(), null, 1);
        setWriteAheadLoggingEnabled(true);
    }

    @Override public void onConfigure(SQLiteDatabase db) { db.setForeignKeyConstraintsEnabled(true); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE dictionaries (id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,revision TEXT,terms INTEGER,metadata INTEGER,frequency_mode TEXT)");
        db.execSQL("CREATE TABLE terms (dictionary INTEGER REFERENCES dictionaries(id) ON DELETE CASCADE,key TEXT,word TEXT,reading TEXT,reading_key TEXT,rules TEXT,score INTEGER,definition TEXT)");
        db.execSQL("CREATE INDEX terms_key ON terms(key,score DESC)");
        db.execSQL("CREATE INDEX terms_reading ON terms(reading_key,score DESC)");
        db.execSQL("CREATE INDEX terms_dictionary ON terms(dictionary)");
        db.execSQL("CREATE TABLE metadata (dictionary INTEGER REFERENCES dictionaries(id) ON DELETE CASCADE,key TEXT,reading TEXT,type TEXT,value TEXT)");
        db.execSQL("CREATE INDEX metadata_key ON metadata(key,reading)");
        db.execSQL("CREATE INDEX metadata_dictionary ON metadata(dictionary)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        throw new IllegalStateException("Unsupported dictionary schema " + oldVersion);
    }

    static String normalize(String value) {
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).trim();
        StringBuilder output = new StringBuilder(normalized.length());
        for (int i = 0; i < normalized.length(); i++) {
            char c = normalized.charAt(i);
            output.append(c >= 'ァ' && c <= 'ヶ' ? (char)(c-0x60) : c);
        }
        return output.toString();
    }

    void importDictionary(InputStream input) throws Exception {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransactionNonExclusive();
        try {
            ContentValues values = new ContentValues();
            values.put("title", "");
            long id = db.insertOrThrow("dictionaries", null, values);
            YomitanImporter.Summary summary = YomitanImporter.read(db, id, input);
            values.put("title", summary.title);
            values.put("revision", summary.revision);
            values.put("terms", summary.terms);
            values.put("metadata", summary.metadata);
            values.put("frequency_mode", summary.frequencyMode);
            db.update("dictionaries", values, "id=?", new String[]{String.valueOf(id)});
            // A successful import of the same dictionary replaces the previous revision atomically.
            db.delete("dictionaries", "title=? AND id<>?", new String[]{summary.title, String.valueOf(id)});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    JSONArray list() throws Exception {
        JSONArray dictionaries = new JSONArray();
        try (Cursor rows = getReadableDatabase().rawQuery(
                "SELECT id,title,revision,terms,metadata FROM dictionaries ORDER BY id", null)) {
            while (rows.moveToNext()) dictionaries.put(new JSONObject().put("id",rows.getLong(0))
                    .put("title",rows.getString(1)).put("revision",rows.getString(2))
                    .put("terms",rows.getInt(3)).put("metadata",rows.getInt(4)));
        }
        return dictionaries;
    }

    void remove(long id) {
        getWritableDatabase().delete("dictionaries", "id=?", new String[]{String.valueOf(id)});
    }

    JSONArray lookup(String input) throws Exception {
        JSONArray candidates = new JSONArray(input);
        if (candidates.length() > 320) throw new IllegalArgumentException();
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor installed = db.rawQuery("SELECT 1 FROM dictionaries LIMIT 1", null)) {
            if (!installed.moveToFirst()) return new JSONArray();
        }
        List<Match> matches = new ArrayList<>();
        Map<String, List<Match>> byForm = new HashMap<>();
        Map<Long, Match> byRow = new LinkedHashMap<>();
        // Candidates arrive in descending matched length. Stop after the first length with definitions.
        int matchedLength = 0;
        for (int i = 0; i < candidates.length(); i++) {
            JSONArray candidate = candidates.getJSONArray(i);
            String key = normalize(candidate.getString(0));
            int length = candidate.getInt(1);
            String rule = candidate.getString(2);
            if (length < matchedLength) break;
            if (key.isEmpty() || key.length() > 160 || length < 1 || length > 80 || rule.length() > 16) continue;
            String cacheKey = key+(rule.isEmpty()?"":"\t");
            List<Match> rows = byForm.get(cacheKey);
            if (rows == null) {
                rows = new ArrayList<>();
                readTerms(db, rows, "key", key);
                if (rule.isEmpty()) readTerms(db, rows, "reading_key", key);
                byForm.put(cacheKey, rows);
            }
            for (Match match : rows) {
                if (!rule.isEmpty() && !match.rules.isEmpty() && !match.rules.contains(" "+rule+" ")) continue;
                if (byRow.putIfAbsent(match.row, match) == null) {
                    matchedLength = length;
                    matches.add(match);
                }
            }
        }
        for (Match match : matches) readMetadata(db, match, true);
        matches.sort(Comparator.comparingLong((Match m)->m.frequencyDictionary).thenComparingDouble(Match::frequencySort)
                .thenComparingLong(m->m.dictionary)
                .thenComparing(Comparator.comparingLong((Match m)->m.score).reversed()));
        JSONArray results = new JSONArray();
        for (int i=0; i<Math.min(matches.size(), 24); i++) results.put(matches.get(i).json());
        // Standalone pitch/frequency dictionaries can also annotate an exact lookup.
        if (matches.isEmpty() && candidates.length() > 0) {
            JSONArray first = candidates.getJSONArray(0);
            String word = first.getString(0);
            if (!word.isEmpty() && word.length() <= 160) {
                Match metadata = new Match();
                metadata.word=word;
                metadata.reading="";
                metadata.title="";
                metadata.definition="";
                readMetadata(db, metadata, false);
                if (metadata.pitch.size() > 0 || metadata.frequency != null) results.put(metadata.json());
            }
        }
        return results;
    }

    private static void readTerms(SQLiteDatabase db, List<Match> matches, String column, String value) {
        String query = "SELECT t.rowid,t.dictionary,t.word,t.reading,t.rules,t.score,t.definition,d.title"
                +" FROM terms t JOIN dictionaries d ON d.id=t.dictionary WHERE t."+column+"=?"
                +" ORDER BY t.score DESC LIMIT 48";
        try (Cursor rows = db.rawQuery(query, new String[]{value})) {
            while (rows.moveToNext()) {
                Match match = new Match();
                match.row=rows.getLong(0);
                match.dictionary=rows.getLong(1);
                match.word=rows.getString(2);
                match.reading=rows.getString(3);
                match.rules=rows.getString(4).trim();
                if (!match.rules.isEmpty()) match.rules=" "+match.rules+" ";
                match.score=rows.getLong(5);
                match.definition=rows.getString(6);
                match.title=rows.getString(7);
                matches.add(match);
            }
        }
    }

    private static void readMetadata(SQLiteDatabase db, Match match, boolean knownReading) throws Exception {
        try (Cursor rows = db.rawQuery("SELECT m.type,m.value,m.reading,d.title,d.frequency_mode,m.dictionary FROM metadata m"
                +" JOIN dictionaries d ON d.id=m.dictionary WHERE m.key=?"
                +(knownReading?" AND m.reading IN ('',?)":"")+" ORDER BY m.dictionary LIMIT 48",
                knownReading?new String[]{normalize(match.word),normalize(match.reading)}:new String[]{normalize(match.word)})) {
            while (rows.moveToNext()) {
                String value = rows.getString(1);
                if (rows.getString(0).equals("freq")) {
                    double frequency = Double.parseDouble(value);
                    String mode = rows.getString(4);
                    long dictionary = rows.getLong(5);
                    if (match.frequency == null || dictionary==match.frequencyDictionary
                            && frequencySort(frequency,mode)<match.frequencySort()) {
                        match.frequency=frequency;
                        match.frequencyMode=mode;
                        match.frequencyDictionary=dictionary;
                    }
                }
                if (rows.getString(0).equals("pitch") && match.pitch.size()<6) {
                    match.pitch.add(new JSONObject().put("reading", rows.getString(2)).put("positions",value).put("title",rows.getString(3)));
                }
            }
        }
    }

    private static double frequencySort(double value, String mode) {
        return "occurrence-based".equals(mode) ? -value : value;
    }

    private static final class Match {
        long row, dictionary, score;
        String word, reading, rules, definition, title;
        Double frequency;
        String frequencyMode;
        long frequencyDictionary=Long.MAX_VALUE;

        double frequencySort() {
            return frequency==null ? Double.POSITIVE_INFINITY : UserDictionaryStore.frequencySort(frequency,frequencyMode);
        }
        List<JSONObject> pitch=new ArrayList<>();
        JSONObject json() throws Exception {
            JSONObject item=new JSONObject().put("word",word).put("reading",reading).put("definition",definition)
                    .put("title",title).put("pitch",new JSONArray(pitch));
            if (frequency != null) item.put("frequency",frequency).put("frequencyMode",frequencyMode);
            return item;
        }
    }
}
