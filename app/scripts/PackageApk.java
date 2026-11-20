import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/** Normalize Windows aapt2 entry paths in both ZIP headers, then add DEX. */
public class PackageApk {
    public static void main(String[] args) throws Exception {
        Set<String> seen=new HashSet<>();
        try(ZipFile input=new ZipFile(args[0]); ZipOutputStream output=new ZipOutputStream(Files.newOutputStream(Path.of(args[2])))){
            Enumeration<? extends ZipEntry> entries=input.entries();
            while(entries.hasMoreElements()){
                ZipEntry original=entries.nextElement();
                String name=original.getName().replace('\\','/');
                if(name.equals("assets/word-knowledge-data.js"))continue; // Replaced in the app by the generated parts.
                if(name.startsWith("assets/audio/"))continue; // Light release keeps original source audio outside APK.
                if(!seen.add(name))throw new IOException("Duplicate APK entry: "+name);
                ZipEntry entry=new ZipEntry(name);entry.setTime(0);entry.setMethod(original.getMethod());
                if(entry.getMethod()==ZipEntry.STORED){entry.setSize(original.getSize());entry.setCompressedSize(original.getSize());entry.setCrc(original.getCrc());}
                output.putNextEntry(entry);
                try(InputStream content=input.getInputStream(original)){content.transferTo(output);}
                output.closeEntry();
            }
            if(!seen.add("classes.dex"))throw new IOException("DEX already present");
            ZipEntry dex=new ZipEntry("classes.dex");dex.setTime(0);output.putNextEntry(dex);Files.copy(Path.of(args[1]),output);output.closeEntry();
        }
    }
}
