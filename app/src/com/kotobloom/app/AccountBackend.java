package com.kotobloom.app;

import android.app.Activity;
import java.util.function.BiConsumer;
import org.json.JSONObject;

interface AccountBackend {
    static AccountBackend open(Activity activity) {
        try {
            Class<?> provider = Class.forName("com.kotobloom.app.GoogleAccountBackend");
            return (AccountBackend) provider.getConstructor(Activity.class).newInstance(activity);
        } catch (ReflectiveOperationException | LinkageError unavailable) {
            return null;
        }
    }

    JSONObject profile();
    void signIn(BiConsumer<JSONObject, String> reply);
    void signOut();
    JSONObject execute(String action, JSONObject request) throws Exception;
}
