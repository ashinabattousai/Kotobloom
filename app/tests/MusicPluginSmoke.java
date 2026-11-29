package com.kotobloom.app;

import java.io.*;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.zip.*;
import org.json.*;

public final class MusicPluginSmoke {
    public static void main(String[] args) throws Exception {
        JSONObject spec=new JSONObject().put("schema",1).put("id","test.music").put("kind","music").put("name","Test")
                .put("version","1").put("capabilities",new JSONArray().put("stream"))
                .put("permissions",new JSONArray().put("network"))
                .put("network",new JSONObject().put("domains",new JSONArray().put("*.example.com"))
                        .put("methods",new JSONArray().put("GET")));
        MusicPluginPackage source=MusicPluginPackage.read(bundle(spec,false,false));
        check(source.id.equals("test.music"));
        check(source.scripts.getString("main.js").contains("module.exports"));
        rejects(()->MusicPluginPackage.read(bundle(spec,true,false)));
        rejects(()->MusicPluginPackage.read(bundle(spec,false,true)));
        check(PluginNetwork.matches("api.example.com",source.domains));
        check(!PluginNetwork.matches("example.com",source.domains));
        check(!PluginNetwork.matches("api.example.com.other",source.domains));
        for(String ip:Arrays.asList("127.0.0.1","10.10.1.1","100.64.0.1","192.168.0.1","169.254.169.254","::1","fc00::1","fe80::1"))
            check(!PluginNetwork.publicAddress(InetAddress.getByName(ip)));
        check(PluginNetwork.publicAddress(InetAddress.getByName("1.1.1.1")));

        Path root=Files.createTempDirectory(Path.of(args[0]),"capture-");
        File part=root.resolve("audio.part").toFile();
        File finalFile=root.resolve("audio").toFile();
        try(MusicMediaCache.Capture capture=new MusicMediaCache.Capture(part,finalFile,6,0)){
            capture.write(4,new byte[]{5,6});
            capture.write(0,new byte[]{1,2});
            check(!finalFile.exists());
            capture.write(2,new byte[]{3,4});
            check(Arrays.equals(Files.readAllBytes(finalFile.toPath()),new byte[]{1,2,3,4,5,6}));
            check(!part.exists());
        }
        System.out.println("PASS: package fingerprints, tampered/traversal rejection, public IP policy and complete-byte cache promotion.");
    }

    private static byte[] bundle(JSONObject manifest,boolean altered,boolean invalidPath) throws Exception {
        byte[] info=manifest.toString().getBytes(StandardCharsets.UTF_8);
        byte[] main="module.exports={};".getBytes(StandardCharsets.UTF_8);
        JSONObject files=new JSONObject().put("manifest.json",MusicPluginPackage.hash(info))
                .put("main.js",MusicPluginPackage.hash(main));
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try(ZipOutputStream zip=new ZipOutputStream(out)){
            entry(zip,"manifest.json",info);
            entry(zip,"files.json",new JSONObject().put("files",files).toString().getBytes(StandardCharsets.UTF_8));
            if(altered)main[0]^=1;
            entry(zip,invalidPath?"../main.js":"main.js",main);
        }
        return out.toByteArray();
    }

    private static void entry(ZipOutputStream out,String name,byte[] data) throws Exception{
        out.putNextEntry(new ZipEntry(name));out.write(data);out.closeEntry();
    }

    private interface Task { void run() throws Exception; }

    private static void rejects(Task task) throws Exception {
        try{task.run();throw new AssertionError("Unsafe test archive was accepted");}
        catch(IOException expected){}
    }

    private static void check(boolean pass){if(!pass)throw new AssertionError();}
}
