package com.kotobloom.app;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

public final class CardMediaStoreSmoke {
    public static void main(String[] args) throws Exception {
        File root = new File(args[0]);
        CardMediaStore source = new CardMediaStore(new File(root,"source"), new File(root,"cache-source"));
        CardMediaStore target = new CardMediaStore(new File(root,"target"), new File(root,"cache-target"));
        byte[] wave = new byte[]{82,73,70,70,36,0,0,0,87,65,86,69};
        byte[] learning = "{\"version\":1,\"custom\":[]}".getBytes(StandardCharsets.UTF_8);
        String name = source.put(wave);
        check(name.equals(source.put(wave)), "same audio must have one stored name");
        byte[] photo = "test webp".getBytes(StandardCharsets.UTF_8);
        byte[] aac = "test m4a".getBytes(StandardCharsets.UTF_8);
        String image = source.put(photo,"webp"), audio = source.put(aac,"m4a");
        check(image.startsWith("snap-")&&image.endsWith(".webp"),"video screenshot name");
        check(audio.startsWith("clip-")&&audio.endsWith(".m4a"),"video audio name");
        JSONArray names = new JSONArray().put(name).put(image).put(audio);
        source.remove(names,names);
        try (InputStream media = source.open(name)) {
            check(Arrays.equals(wave,media.readAllBytes()),"retained audio must remain readable");
        }
        ByteArrayOutputStream exported=new ByteArrayOutputStream();
        source.exportArchive(learning,names,exported);
        byte[] archive=exported.toByteArray();
        JSONObject preview=target.prepareArchive(new ByteArrayInputStream(archive),1024);
        check(preview.getString("raw").equals(new String(learning,StandardCharsets.UTF_8)),"learning metadata round trip");
        check(preview.getJSONArray("media").length()==3,"media manifest round trip");
        missing(target,name);
        target.discard(preview.getString("token"));
        missing(target,name);
        preview=target.prepareArchive(new ByteArrayInputStream(archive),1024);
        target.commit(preview.getString("token"));
        try (InputStream media = target.open(name)) {
            check(Arrays.equals(wave,media.readAllBytes()),"restored bytes match original");
        }
        try (InputStream frame = target.open(image); InputStream clip = target.open(audio)) {
            check(Arrays.equals(photo,frame.readAllBytes()),"restored screenshot bytes");
            check(Arrays.equals(aac,clip.readAllBytes()),"restored M4A bytes");
        }
        target.remove(names,new JSONArray());
        missing(target,image);
        missing(target,audio);
        missing(target,name);
        corruptRejected(target,archive,false);
        corruptRejected(target,archive,true);
        System.out.println("PASS: native stores, ZIP export/preview/cancel/commit, hash and path validation, and unreferenced media removal.");
    }

    private static void corruptRejected(CardMediaStore target,byte[] archive,boolean traversal) throws Exception {
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try (ZipOutputStream out=new ZipOutputStream(bytes);
             ZipInputStream in=new ZipInputStream(new ByteArrayInputStream(archive))) {
            for (ZipEntry entry;(entry=in.getNextEntry())!=null;) {
                String path=entry.getName();
                byte[] data=in.readAllBytes();
                if (path.startsWith("card-media/") && !traversal) data[0]^=1;
                out.putNextEntry(new ZipEntry(path.startsWith("card-media/") && traversal?"card-media/../"+path.substring("card-media/".length()):path));
                out.write(data);
                out.closeEntry();
            }
        }
        try {
            target.prepareArchive(new ByteArrayInputStream(bytes.toByteArray()),1024);
            throw new AssertionError("tampered archive was accepted");
        } catch (IOException expected) {}
    }

    private static void missing(CardMediaStore store,String name) throws Exception {
        try (InputStream unused=store.open(name)) {
            throw new AssertionError("clip must be absent");
        } catch (IOException expected) {}
    }

    private static void check(boolean value,String message) {
        if (!value) throw new AssertionError(message);
    }
}
