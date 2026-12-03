import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import java.util.*;
import java.util.zip.*;
import org.tukaani.xz.DeltaOptions;
import org.tukaani.xz.FilterOptions;
import org.tukaani.xz.LZMA2Options;
import org.tukaani.xz.XZ;
import org.tukaani.xz.XZOutputStream;

/** Normalize Windows aapt2 entry paths in both ZIP headers, then add DEX. */
public class PackageApk {
    private static final String CASSETTE = "assets/cassette.css";
    private static final String INDEX = "assets/index.html";
    private static final String RUNTIME = "assets/app-runtime.js";
    private static final Pattern SCRIPT_REGION =
            Pattern.compile("(?s)<!-- app-runtime:start -->(.*?)<!-- app-runtime:end -->");
    private static final Pattern SCRIPT = Pattern.compile("<script src=\"([a-z0-9-]+\\.js)\"></script>");
    private static final Pattern LAYER_IMPORT = Pattern.compile(
            "(?m)^@import url\\(\"([a-z-]+\\.css)\"\\) layer\\(([a-z-]+)\\);");

    private static String assetText(ZipFile apk, String normalizedPath) throws IOException {
        ZipEntry entry = apk.getEntry(normalizedPath);
        if (entry == null) entry = apk.getEntry(normalizedPath.replace('/', '\\'));
        if (entry == null) throw new IOException("Missing APK asset: " + normalizedPath);
        try (InputStream content = apk.getInputStream(entry)) {
            return new String(content.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static byte[] bundleStyles(ZipFile apk, Set<String> sources) throws IOException {
        Matcher imports = LAYER_IMPORT.matcher(assetText(apk, CASSETTE));
        StringBuilder css = new StringBuilder();
        while (imports.find()) {
            String source = "assets/" + imports.group(1);
            if (!sources.add(source)) throw new IOException("Duplicate stylesheet: " + source);
            String block = "@layer " + imports.group(2) + " {\n" + assetText(apk, source) + "\n}";
            imports.appendReplacement(css, Matcher.quoteReplacement(block));
        }
        imports.appendTail(css);
        if (Pattern.compile("(?m)^\\s*@import\\b").matcher(css).find())
            throw new IOException("Unbundled stylesheet import in " + CASSETTE);
        return css.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static void bundleRuntime(ZipFile apk, Set<String> sources, Map<String, byte[]> generated) throws IOException {
        String index = assetText(apk, INDEX);
        Matcher region = SCRIPT_REGION.matcher(index);
        if (!region.find()) throw new IOException("Missing application script region");
        String scripts = region.group(1);
        if (!SCRIPT.matcher(scripts).replaceAll("").isBlank())
            throw new IOException("Only ordered external scripts may be bundled");

        StringBuilder javascript = new StringBuilder("'use strict';\n");
        Matcher script = SCRIPT.matcher(scripts);
        while (script.find()) {
            String name = script.group(1);
            String source = "assets/" + name;
            if (!sources.add(source)) throw new IOException("Duplicate script: " + source);
            javascript.append("\n// ").append(name).append('\n').append(assetText(apk, source)).append("\n;\n");
        }
        String bundledIndex = region.replaceFirst(Matcher.quoteReplacement("<script src=\"app-runtime.js\"></script>"));
        generated.put(INDEX, bundledIndex.getBytes(StandardCharsets.UTF_8));
        generated.put(RUNTIME, javascript.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static void writeAsset(ZipOutputStream output, String name, byte[] contents) throws IOException {
        writeAsset(output,name,contents,false);
    }

    private static void writeAsset(ZipOutputStream output,String name,byte[] contents,boolean stored) throws IOException {
        ZipEntry entry = new ZipEntry(name);
        entry.setTime(0);
        if(stored){
            CRC32 crc=new CRC32();
            crc.update(contents);
            entry.setMethod(ZipEntry.STORED);
            entry.setSize(contents.length);
            entry.setCompressedSize(contents.length);
            entry.setCrc(crc.getValue());
        }
        output.putNextEntry(entry);
        output.write(contents);
        output.closeEntry();
    }

    private static boolean packedDictionary(String name){
        return name.equals("assets/online-books/definitions-v1.sqlite.gz")
                ||name.matches("assets/book-tokenizer/dict/[a-z_]+\\.dat\\.gz");
    }

    private static void packDictionary(ZipFile input,ZipEntry original,ZipOutputStream output,String name) throws IOException{
        // Adjacent 32-bit trie offsets have correlated bytes. Keep the same decoder memory budget.
        LZMA2Options compression=new LZMA2Options(4);
        boolean trieOffsets=name.endsWith("/base.dat.gz") || name.endsWith("/check.dat.gz");
        FilterOptions[] filters=trieOffsets?new FilterOptions[]{new DeltaOptions(4),compression}:new FilterOptions[]{compression};
        ByteArrayOutputStream buffer=new ByteArrayOutputStream();
        try(InputStream gzip=new GZIPInputStream(input.getInputStream(original),65536);
            XZOutputStream xz=new XZOutputStream(buffer,filters,XZ.CHECK_CRC32)){
            gzip.transferTo(xz);
        }
        writeAsset(output,name.substring(0,name.length()-3)+".xz",buffer.toByteArray(),true);
    }

    private static byte[] androidTokenizer(ZipFile input,ZipEntry entry) throws IOException {
        String source;
        try(InputStream content=input.getInputStream(entry)){
            source=new String(content.readAllBytes(),StandardCharsets.UTF_8);
        }
        String marker="var arraybuffer = this.response;";
        if(source.indexOf(marker)<0||source.indexOf(marker)!=source.lastIndexOf(marker))
            throw new IOException("Unexpected Kuromoji loader");
        String adapter=marker+"\n"
                +"        if (xhr.getResponseHeader('X-Kotobloom-Dictionary') === 'raw') {\n"
                +"            callback(null, arraybuffer);\n"
                +"            return;\n"
                +"        }";
        return source.replace(marker,adapter).getBytes(StandardCharsets.UTF_8);
    }

    public static void main(String[] args) throws Exception {
        Set<String> seen=new HashSet<>();
        try(ZipFile input=new ZipFile(args[0]); ZipOutputStream output=new ZipOutputStream(Files.newOutputStream(Path.of(args[2])))){
            output.setLevel(Deflater.BEST_COMPRESSION);
            Set<String> bundledSources = new HashSet<>();
            Map<String, byte[]> generated = new HashMap<>();
            generated.put(CASSETTE, bundleStyles(input, bundledSources));
            bundleRuntime(input, bundledSources, generated);
            Enumeration<? extends ZipEntry> entries=input.entries();
            while(entries.hasMoreElements()){
                ZipEntry original=entries.nextElement();
                String name=original.getName().replace('\\','/');
                if(bundledSources.contains(name))continue;
                if(name.equals("assets/word-knowledge-data.js"))continue; // Replaced in the app by the generated parts.
                if(name.startsWith("assets/audio/"))continue; // Light release keeps original source audio outside APK.
                if(!seen.add(name))throw new IOException("Duplicate APK entry: "+name);
                byte[] replacement = generated.remove(name);
                if(replacement != null){
                    writeAsset(output, name, replacement);
                    continue;
                }
                if(packedDictionary(name)){
                    packDictionary(input,original,output,name);
                    continue;
                }
                if(name.equals("assets/book-tokenizer/kuromoji.js")){
                    writeAsset(output,name,androidTokenizer(input,original));
                    continue;
                }
                ZipEntry entry=new ZipEntry(name);entry.setTime(0);entry.setMethod(original.getMethod());
                if(entry.getMethod()==ZipEntry.STORED){entry.setSize(original.getSize());entry.setCompressedSize(original.getSize());entry.setCrc(original.getCrc());}
                output.putNextEntry(entry);
                try(InputStream content=input.getInputStream(original)){content.transferTo(output);}
                output.closeEntry();
            }
            if (generated.size() != 1 || !generated.containsKey(RUNTIME))
                throw new IOException("Invalid generated assets: " + generated.keySet());
            writeAsset(output, RUNTIME, generated.get(RUNTIME));
            if(!seen.add("classes.dex"))throw new IOException("DEX already present");
            ZipEntry dex=new ZipEntry("classes.dex");dex.setTime(0);output.putNextEntry(dex);Files.copy(Path.of(args[1]),output);output.closeEntry();
        }
    }
}
