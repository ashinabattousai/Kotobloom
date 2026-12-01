package com.kotobloom.app;

import android.content.Context;
import android.util.Base64;
import java.io.IOException;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

final class PluginSandboxRuntime {
    private PluginSandboxRuntime(){}

    static Object invoke(Context context,MusicPluginStore store,MusicPluginPackage pack,String action,JSONObject args) throws Exception{
        if(!pack.capabilities.contains(action)||!store.active(pack))throw new IOException("插件未声明该能力或授权已撤销。");
        JSONObject call=new JSONObject().put("type","start").put("mode","koto").put("scripts",pack.scripts).put("action",action).put("args",args);
        return LxScriptRuntime.execute(context,call,pack.domains,message->{
            if(!store.active(pack))throw new IOException("插件授权已撤销。");
            switch(message.getString("type")){
                case "http":return PluginNetwork.request(message,pack);
                case "storage":case "credentials":return store.storage(pack,message.getString("type"),message);
                case "crypto":return new JSONObject().put("value",crypto(message));
                default:throw new IOException("插件接口无效。");
            }
        });
    }

    private static String crypto(JSONObject message) throws Exception {
        String op=message.getString("op");
        byte[] data=message.has("dataBase64")?decode(message,"dataBase64")
                :message.optString("data").getBytes(StandardCharsets.UTF_8);
        if(data.length>65536)throw new IOException("加密输入超过 64 KB。");
        switch(op){
            case "md5":return digest("MD5",data);
            case "sha1":return digest("SHA-1",data);
            case "sha256":return digest("SHA-256",data);
            case "hmac":
                String algorithm=message.optString("algorithm","sha256");
                if(!algorithm.equals("sha1")&&!algorithm.equals("sha256"))throw new IOException("HMAC 算法不受支持。");
                String name=algorithm.equals("sha1")?"HmacSHA1":"HmacSHA256";
                Mac mac=Mac.getInstance(name);
                mac.init(new SecretKeySpec(decode(message,"keyBase64"),name));
                return hex(mac.doFinal(data));
            case "aes":
                String mode=message.getString("mode").toUpperCase(Locale.ROOT);
                if(!mode.equals("CBC")&&!mode.equals("ECB"))throw new IOException("AES 模式不受支持。");
                Cipher cipher=Cipher.getInstance("AES/"+mode+"/PKCS5Padding");
                SecretKeySpec key=new SecretKeySpec(decode(message,"keyBase64"),"AES");
                int direction=message.optBoolean("decrypt")?Cipher.DECRYPT_MODE:Cipher.ENCRYPT_MODE;
                if(mode.equals("CBC"))cipher.init(direction,key,new IvParameterSpec(decode(message,"ivBase64")));
                else cipher.init(direction,key);
                return Base64.encodeToString(cipher.doFinal(data),Base64.NO_WRAP);
            case "rsaRaw":
                BigInteger modulus=new BigInteger(message.getString("modulusHex"),16);
                BigInteger exponent=new BigInteger(message.getString("exponentHex"),16);
                if(modulus.signum()!=1||modulus.bitLength()>8192||exponent.signum()!=1||exponent.bitLength()>32
                        ||data.length>1024)throw new IOException("RSA 参数无效。");
                return new BigInteger(1,data).modPow(exponent,modulus).toString(16);
            default:throw new IOException("插件加密操作不受支持。");
        }
    }

    private static byte[] decode(JSONObject message,String field) throws Exception {
        return Base64.decode(message.getString(field),Base64.DEFAULT);
    }

    private static String digest(String algorithm,byte[] data) throws Exception {
        return hex(MessageDigest.getInstance(algorithm).digest(data));
    }

    private static String hex(byte[] data){
        StringBuilder out=new StringBuilder();
        for(byte value:data)out.append(String.format(Locale.ROOT,"%02x",value&255));
        return out.toString();
    }
}
