package com.kotobloom.app;

import android.util.AtomicFile;
import org.json.JSONObject;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Private snapshots for the separate account preview APK. */
final class AccountPreviewStore {
    static final String PACKAGE = "com.kotobloom.app.accounttest";
    private static final int MAX_BYTES = 3 * 1024 * 1024;
    private final File directory;

    AccountPreviewStore(File privateDirectory) {
        directory = new File(privateDirectory, "account-preview");
    }

    JSONObject execute(String action, JSONObject request) throws Exception {
        String id = request.optString("id");
        if (!id.equals("a") && !id.equals("b")) throw new IOException("测试账号不存在。");
        AtomicFile file = new AtomicFile(new File(directory, id + ".json"));
        switch (action) {
            case "read":
                try {
                    return new JSONObject().put("snapshot", new JSONObject(new String(file.readFully(), StandardCharsets.UTF_8)));
                } catch (FileNotFoundException empty) {
                    return new JSONObject().put("snapshot", JSONObject.NULL);
                }
            case "write":
                JSONObject snapshot = request.getJSONObject("snapshot");
                if (snapshot.optInt("version") != 1 || snapshot.optJSONObject("data") == null)
                    throw new IOException("测试备份格式无效。");
                byte[] bytes = snapshot.toString().getBytes(StandardCharsets.UTF_8);
                if (bytes.length > MAX_BYTES) throw new IOException("测试备份超出容量。");
                FileOutputStream output = file.startWrite();
                try {
                    output.write(bytes);
                    file.finishWrite(output);
                } catch (IOException failure) {
                    file.failWrite(output);
                    throw failure;
                }
                return new JSONObject();
            default:
                throw new IOException("未知的测试账号操作。");
        }
    }
}
