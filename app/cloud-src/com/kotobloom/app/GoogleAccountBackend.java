package com.kotobloom.app;

import android.app.Activity;
import android.os.CancellationSignal;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.gms.tasks.Tasks;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.FirebaseNetworkException;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.firestore.Blob;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.FirebaseFirestoreException;
import com.google.firebase.firestore.FirebaseFirestoreSettings;
import com.google.firebase.firestore.MemoryCacheSettings;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import org.json.JSONObject;

final class GoogleAccountBackend implements AccountBackend {
    private static final int CHUNK_SIZE = 768 * 1024;
    private static final int MAX_CHUNKS = 5;
    private static final int MAX_STATE_BYTES = 12 * 1024 * 1024;
    private final Activity activity;
    private final FirebaseAuth auth = FirebaseAuth.getInstance();
    private final FirebaseFirestore database = FirebaseFirestore.getInstance();
    private final CredentialManager credentials;

    public GoogleAccountBackend(Activity activity) {
        this.activity = activity;
        credentials = CredentialManager.create(activity);
        database.setFirestoreSettings(new FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build());
    }

    @Override public JSONObject profile() {
        FirebaseUser user = auth.getCurrentUser();
        JSONObject profile = new JSONObject();
        if (user != null) {
            MusicCatalog.put(profile, "uid", user.getUid());
            MusicCatalog.put(profile, "email", user.getEmail());
        }
        return profile;
    }

    @Override public void signIn(BiConsumer<JSONObject, String> reply) {
        if (auth.getCurrentUser() != null) {
            reply.accept(profile(), null);
            return;
        }
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(activity.getString(R.string.default_web_client_id)).build())
            .build();
        credentials.getCredentialAsync(activity, request, new CancellationSignal(), activity::runOnUiThread,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override public void onResult(GetCredentialResponse response) {
                    Credential credential = response.getCredential();
                    if (!(credential instanceof CustomCredential)
                        || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        reply.accept(null, "无法读取 Google 登录凭据。");
                        return;
                    }
                    try {
                        String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                        auth.signInWithCredential(GoogleAuthProvider.getCredential(token, null))
                            .addOnSuccessListener(activity, result -> reply.accept(profile(), null))
                            .addOnFailureListener(activity, error -> reply.accept(null, error instanceof FirebaseNetworkException
                                ? "无法连接 Google 账号验证服务，请检查平板网络后重试。"
                                : "Google 账号验证失败，请重试。"));
                    } catch (RuntimeException error) {
                        reply.accept(null, "无法读取 Google 登录凭据。");
                    }
                }

                @Override public void onError(GetCredentialException error) {
                    reply.accept(null, error instanceof GetCredentialCancellationException
                        ? "Google 登录未完成。若是在选中账号后出现此提示，请确认平板网络可以访问 Google，再重试。"
                        : "无法打开 Google 登录，请检查网络和 Google Play 服务。");
                }
            });
    }

    @Override public void signOut() {
        auth.signOut();
        credentials.clearCredentialStateAsync(new ClearCredentialStateRequest(), new CancellationSignal(),
            activity::runOnUiThread, new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override public void onResult(Void unused) {}
                @Override public void onError(ClearCredentialException error) {}
            });
    }

    private DocumentReference stateFor(JSONObject request) throws IOException {
        FirebaseUser user = auth.getCurrentUser();
        if (user == null || !user.getUid().equals(request.optString("uid")))
            throw new IOException("账号已切换，请重新登录。");
        return database.collection("users").document(user.getUid()).collection("sync").document("state");
    }

    @Override public JSONObject execute(String action, JSONObject request) throws Exception {
        DocumentReference state = stateFor(request);
        if ("read".equals(action)) return read(state);
        if ("write".equals(action)) return write(state, request.optString("revision"), request.getJSONObject("manifest"));
        throw new IOException("未知的账号同步操作。");
    }

    private JSONObject read(DocumentReference state) throws Exception {
        return Tasks.await(database.runTransaction(transaction -> {
            DocumentSnapshot header = transaction.get(state);
            JSONObject result = new JSONObject();
            if (!header.exists()) {
                MusicCatalog.put(result, "revision", "");
                MusicCatalog.put(result, "manifest", JSONObject.NULL);
                return result;
            }
            Long count = header.getLong("count");
            String revision = header.getString("revision");
            if (count == null || count < 1 || count > MAX_CHUNKS || revision == null) throw invalidSnapshot();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            for (int i = 0; i < count; i++) {
                Blob part = transaction.get(state.getParent().document("part-" + i)).getBlob("bytes");
                if (part == null) throw invalidSnapshot();
                byte[] data = part.toBytes();
                if (data.length == 0 || data.length > CHUNK_SIZE) throw invalidSnapshot();
                bytes.write(data, 0, data.length);
            }
            try {
                MusicCatalog.put(result, "revision", revision);
                MusicCatalog.put(result, "manifest", decompress(bytes.toByteArray()));
                return result;
            } catch (Exception invalid) {
                throw invalidSnapshot();
            }
        }), 25, TimeUnit.SECONDS);
    }

    private JSONObject write(DocumentReference state, String expected, JSONObject manifest) throws Exception {
        byte[] data = compress(manifest);
        int count = (data.length + CHUNK_SIZE - 1) / CHUNK_SIZE;
        if (count < 1 || count > MAX_CHUNKS) throw new IOException("学习记录超出账号同步容量。");
        boolean conflict = Tasks.await(database.runTransaction(transaction -> {
            DocumentSnapshot current = transaction.get(state);
            String revision = current.exists() ? current.getString("revision") : "";
            if (!expected.equals(revision)) return true;
            Map<String, Object> header = new HashMap<>();
            header.put("revision", UUID.randomUUID().toString());
            header.put("count", count);
            transaction.set(state, header);
            for (int i = 0; i < count; i++) {
                byte[] part = Arrays.copyOfRange(data, i * CHUNK_SIZE, Math.min(data.length, (i + 1) * CHUNK_SIZE));
                transaction.set(state.getParent().document("part-" + i), Collections.singletonMap("bytes", Blob.fromBytes(part)));
            }
            Long previous = current.getLong("count");
            for (int i = count; previous != null && i < Math.min(previous, MAX_CHUNKS); i++)
                transaction.delete(state.getParent().document("part-" + i));
            return false;
        }), 25, TimeUnit.SECONDS);
        return new JSONObject().put("conflict", conflict);
    }

    private static byte[] compress(JSONObject manifest) throws IOException {
        byte[] clear = manifest.toString().getBytes(StandardCharsets.UTF_8);
        if (clear.length > MAX_STATE_BYTES) throw new IOException("学习记录超出账号同步容量。");
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (GZIPOutputStream zip = new GZIPOutputStream(output)) {
            zip.write(clear);
        }
        return output.toByteArray();
    }

    private static JSONObject decompress(byte[] compressed) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (GZIPInputStream zip = new GZIPInputStream(new ByteArrayInputStream(compressed))) {
            byte[] buffer = new byte[8192];
            for (int count; (count = zip.read(buffer)) != -1;) {
                if (count > MAX_STATE_BYTES - output.size()) throw invalidSnapshot();
                output.write(buffer, 0, count);
            }
        }
        return new JSONObject(output.toString("UTF-8"));
    }

    private static FirebaseFirestoreException invalidSnapshot() {
        return new FirebaseFirestoreException("账号中的同步数据无法读取。", FirebaseFirestoreException.Code.DATA_LOSS);
    }
}
